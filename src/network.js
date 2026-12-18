import { joinRoom } from 'https://esm.run/trystero';

export class MultiplayerRoom {
  constructor({ onRoster, onInput, onSnapshot, onEvent, onStatus }) {
    this.room = null;
    this.selfId = null;
    this.roomId = null;
    this.profileState = null;
    this.inputAction = null;
    this.snapshotAction = null;
    this.eventAction = null;
    this.unsubs = [];

    this.onRoster = onRoster;
    this.onInput = onInput;
    this.onSnapshot = onSnapshot;
    this.onEvent = onEvent;
    this.onStatus = onStatus;
  }

  async connect(roomId, profile) {
    await this.leave();

    const cleanRoom = roomId.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 20) || 'arena-1';
    this.roomId = cleanRoom;

    // Unique per GitHub Pages repo so forks don't collide on public relays
    const pathSlug = location.pathname.replace(/\/index\.html$/, '').replace(/[^a-zA-Z0-9/_-]/g, '');
    const appId = `rvb-prism:${location.hostname}${pathSlug}`;

    // identity: 'none' lets you test multiplayer cleanly with two tabs on one machine
    this.room = joinRoom({ appId, identity: 'none', maxUsers: 8 }, cleanRoom);

    const { userId } = await this.room.getSelf();
    this.selfId = userId;

    this.profileState = this.room.makeUserState('profile', {
      name: profile.name,
      team: profile.team,
      spectate: !!profile.spectate,
      joinedAt: Date.now()
    });
    await this.profileState.set({
      name: profile.name,
      team: profile.team,
      spectate: !!profile.spectate,
      joinedAt: Date.now()
    });

    this.inputAction = this.room.makeAction('input');
    this.snapshotAction = this.room.makeAction('snap');
    this.eventAction = this.room.makeAction('evt');

    this.unsubs.push(
      this.room.onError((err) => {
        this.onStatus?.(`Net: ${err.code || err.message}`);
      }),
      this.room.onUserJoin(() => this.emitRoster()),
      this.room.onUserLeave(() => this.emitRoster()),
      this.profileState.onChange(() => this.emitRoster()),
      this.inputAction.onMessage((data, { userId: sender }) => this.onInput?.(sender, data)),
      this.snapshotAction.onMessage((data, { userId: sender }) => this.onSnapshot?.(sender, data)),
      this.eventAction.onMessage((data) => this.onEvent?.(data))
    );

    this.emitRoster();
    return { selfId: this.selfId, roomId: cleanRoom };
  }

  getConnectedUserIds() {
    if (!this.room || !this.selfId) return [];
    const peers = Object.keys(this.room.getUsers());
    return Array.from(new Set([this.selfId, ...peers])).sort((a, b) => a.localeCompare(b));
  }

  isHost() {
    if (!this.room || !this.selfId) return true;
    const ids = this.getConnectedUserIds();
    return ids.length === 0 || ids[0] === this.selfId;
  }

  getHumans() {
    if (!this.room || !this.profileState) return [];
    const all = this.profileState.getAll();
    return this.getConnectedUserIds()
      .map((id) => {
        const p = all[id];
        if (!p || p.spectate) return null;
        return {
          id,
          name: p.name || 'Pilot',
          team: p.team === 'red' || p.team === 'blue' ? p.team : null,
          joinedAt: p.joinedAt || 0
        };
      })
      .filter(Boolean);
  }

  emitRoster() {
    this.onRoster?.({
      isHost: this.isHost(),
      peerCount: this.getConnectedUserIds().length,
      humans: this.getHumans()
    });
  }

  sendInput(input) {
    if (!this.inputAction) return;
    this.inputAction.send(input).catch(() => {});
  }

  sendSnapshot(snapshot) {
    if (!this.snapshotAction) return;
    this.snapshotAction.send(snapshot).catch(() => {});
  }

  sendEvent(evt) {
    if (!this.eventAction) return;
    this.eventAction.send(evt).catch(() => {});
  }

  async leave() {
    for (const unsub of this.unsubs) {
      try { unsub(); } catch {}
    }
    this.unsubs = [];
    if (this.room) {
      try { await this.room.leave(); } catch {}
    }
    this.room = null;
    this.profileState = null;
    this.inputAction = null;
    this.snapshotAction = null;
    this.eventAction = null;
    this.selfId = null;
  }
}
