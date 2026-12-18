import { OLLAMA_INTERVAL_MS } from './config.js';
import { createInitialState, syncBotRoster, stepGame, serializeSnapshot } from './engine.js';
import { computeBotInputs, applyHeuristicOrders } from './bots.js';
import { OllamaCommander } from './ollama.js';
import { InputController } from './input.js';
import { MultiplayerRoom } from './network.js';
import { ArenaRenderer } from './renderer.js';
import { sound } from './audio.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game-canvas');
const renderer = new ArenaRenderer(canvas);
const ollama = new OllamaCommander();

const touchLayer = $('touch-layer');
const input = new InputController(canvas, {
  joyMove: $('joy-move'),
  joyMoveKnob: $('joy-move-knob'),
  joyAim: $('joy-aim'),
  joyAimKnob: $('joy-aim-knob'),
  dashBtn: $('btn-touch-dash')
});

let state = createInitialState(3);
let inMatch = false;
let spectate = false;
let localId = 'local-1';
let forceTouch = InputController.isTouchDevice();
let lastFrame = performance.now();
let lastSnapSend = 0;
let lastInputSend = 0;
let lastOllamaTick = 0;
let currentHumans = [];
let remoteInputs = {};
let isHostMode = true;
let victoryShown = false;

const net = new MultiplayerRoom({
  onRoster: ({ isHost, peerCount, humans }) => {
    isHostMode = isHost;
    currentHumans = assignTeams(humans);
    $('status-badge').textContent = peerCount > 1
      ? `${peerCount} LIVE${isHost ? ' · HOST' : ''}`
      : (spectate ? 'BOT MATCH' : 'SOLO + BOTS');
    if (inMatch && isHost) {
      syncBotRoster(state, currentHumans, getTeamSize());
    }
  },
  onInput: (userId, payload) => {
    if (isHostMode) remoteInputs[userId] = payload;
  },
  onSnapshot: (senderId, snap) => {
    if (isHostMode || !snap) return;
    // Preserve local visual particles smoothly when updating from host
    state = { ...snap, particles: state.particles || [] };
    if (snap.phase === 'victory' && !victoryShown) showVictory();
    if (snap.phase === 'playing' && victoryShown) {
      victoryShown = false;
      $('victory').classList.add('hidden');
    }
  },
  onEvent: (evt) => {
    if (!evt) return;
    if (evt.type === 'score' || evt.type === 'victory' || evt.type === 'flag' || evt.type === 'tag') {
      sound.play(evt.type);
    }
  },
  onStatus: (msg) => {
    $('lobby-status').textContent = msg;
  }
});

// Pre-fill room code from ?room=invite link
const params = new URLSearchParams(location.search);
if (params.get('room')) {
  $('input-room').value = params.get('room');
}

$('ollama-cors-tip').textContent =
  `Allow this origin in Ollama:\nOLLAMA_ORIGINS="${location.origin}" ollama serve`;

function getTeamSize() {
  return parseInt($('input-size').value, 10) || 3;
}

function assignTeams(humans) {
  let redCount = 0;
  let blueCount = 0;
  const fixed = humans.map((h) => {
    if (h.team === 'red') redCount++;
    if (h.team === 'blue') blueCount++;
    return { ...h };
  });
  return fixed.map((h) => {
    if (h.team === 'red' || h.team === 'blue') return h;
    if (redCount <= blueCount) { redCount++; return { ...h, team: 'red' }; }
    blueCount++;
    return { ...h, team: 'blue' };
  });
}

function updateTouchVisibility() {
  touchLayer.classList.toggle('hidden', !inMatch || spectate || !forceTouch);
  $('btn-touch-toggle').classList.toggle('active', forceTouch);
}

async function startMatch(asSpectator = false) {
  sound.unlock();
  spectate = asSpectator;
  victoryShown = false;
  inMatch = true;
  remoteInputs = {};

  const name = ($('input-name').value || 'Pilot').trim().slice(0, 14);
  const roomCode = ($('input-room').value || 'arena-1').trim();
  const teamPref = $('input-team').value;
  const teamSize = getTeamSize();

  $('lobby-status').textContent = 'Connecting room...';
  $('lobby').classList.add('hidden');
  $('victory').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('feed').classList.remove('hidden');
  updateTouchVisibility();

  state = createInitialState(teamSize);
  applyHeuristicOrders(state);

  // Start playing immediately with local bots while WebRTC connects in background
  localId = 'local-1';
  if (!spectate) {
    const startTeam = teamPref === 'blue' ? 'blue' : 'red';
    syncBotRoster(state, [{ id: localId, name, team: startTeam }], teamSize);
  } else {
    syncBotRoster(state, [], teamSize);
  }

  try {
    const info = await net.connect(roomCode, { name, team: teamPref, spectate });
    localId = info.selfId;
    const url = new URL(location.href);
    url.searchParams.set('room', info.roomId);
    history.replaceState({}, '', url.toString());
    if (isHostMode) {
      syncBotRoster(state, assignTeams(net.getHumans()), teamSize);
    }
    $('lobby-status').textContent = '';
  } catch (err) {
    // Offline/blocked relay fallback keeps solo + Ollama bots fully playable
    $('status-badge').textContent = 'LOCAL + BOTS';
    isHostMode = true;
    console.warn('P2P fallback to local mode:', err);
  }
}

async function leaveToLobby() {
  inMatch = false;
  victoryShown = false;
  await net.leave();
  $('hud').classList.add('hidden');
  $('feed').classList.add('hidden');
  $('victory').classList.add('hidden');
  $('lobby').classList.remove('hidden');
  updateTouchVisibility();
}

function showVictory() {
  victoryShown = true;
  $('victory').classList.remove('hidden');
  const t = $('victory-title');
  t.textContent = state.winner === 'draw' ? 'DRAW MATCH' : `${state.winner.toUpperCase()} TEAM WINS`;
  $('victory-score').textContent = `${state.redScore} - ${state.blueScore}`;

  const rows = Object.values(state.players)
    .sort((a, b) => (b.captures * 3 + b.kills) - (a.captures * 3 + a.kills))
    .map((p) => `<div class="score-row ${p.team}"><span>${p.name}${p.isBot ? ' (Bot)' : ''}</span><span>${p.captures} cap &bull; ${p.kills} tag</span></div>`)
    .join('');
  $('scoreboard').innerHTML = rows;
}

function renderHud() {
  $('score-red').textContent = String(state.redScore);
  $('score-blue').textContent = String(state.blueScore);
  const secs = Math.ceil(state.timer);
  const m = Math.floor(secs / 60);
  const s = String(secs % 60).padStart(2, '0');
  $('match-timer').textContent = `${String(m).padStart(2, '0')}:${s}`;

  const aiEl = $('ai-badge');
  const usingOllama = state.aiSource === 'ollama';
  aiEl.textContent = usingOllama ? 'AI: OLLAMA' : 'AI: AUTO';
  aiEl.className = `badge ${usingOllama ? 'ai-ollama' : 'ai-auto'}`;

  $('feed').innerHTML = (state.feed || [])
    .slice(0, 4)
    .map((item) => `<div class="feed-item ${item.team}">${item.text}</div>`)
    .join('');
}

async function runOllamaTick(now) {
  if (now - lastOllamaTick < OLLAMA_INTERVAL_MS) return;
  lastOllamaTick = now;

  if (ollama.enabled && ollama.connected) {
    const orders = await ollama.requestTactics(state);
    if (orders && orders.length > 0) {
      state.aiSource = 'ollama';
      for (const o of orders) {
        const bot = state.players[o.id];
        if (!bot || !bot.isBot) continue;
        bot.role = o.role;
        if (o.callout) {
          bot.lastCallout = o.callout;
          bot.calloutTimer = 2.8;
        }
      }
      return;
    }
  }
  state.aiSource = 'auto';
  applyHeuristicOrders(state);
}

function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
  lastFrame = now;
  const timeSec = now / 1000;

  if (inMatch) {
    const localPlayer = state.players[localId];
    const localInput = spectate
      ? null
      : input.sample(localPlayer, (sx, sy) => renderer.screenToWorld(sx, sy));

    if (isHostMode) {
      runOllamaTick(now);
      const inputsById = { ...remoteInputs, ...computeBotInputs(state, timeSec) };
      if (localInput && localId) inputsById[localId] = localInput;

      stepGame(state, inputsById, dt, (evt) => {
        if (evt.actorId === localId || ['score', 'flag', 'victory', 'tag'].includes(evt.type)) {
          sound.play(evt.type);
        }
        if (['score', 'flag', 'victory', 'tag'].includes(evt.type)) {
          net.sendEvent(evt);
        }
      });

      if (state.phase === 'victory' && !victoryShown) showVictory();

      if (now - lastSnapSend > 50) {
        lastSnapSend = now;
        net.sendSnapshot(serializeSnapshot(state));
      }
    } else if (localInput && now - lastInputSend > 35) {
      lastInputSend = now;
      net.sendInput(localInput);
    }

    renderHud();
  } else {
    // Live animated background bot scrimmage behind the lobby
    const demoInputs = computeBotInputs(state, timeSec);
    if (Object.keys(state.players).length === 0) syncBotRoster(state, [], 2);
    stepGame(state, demoInputs, dt);
    if (state.phase === 'victory') {
      state = createInitialState(2);
      syncBotRoster(state, [], 2);
    }
  }

  renderer.render(state, spectate ? null : localId, timeSec);
  requestAnimationFrame(loop);
}

// UI Bindings
$('btn-play').addEventListener('click', () => startMatch(false));
$('btn-watch').addEventListener('click', () => startMatch(true));
$('btn-leave').addEventListener('click', leaveToLobby);
$('btn-victory-lobby').addEventListener('click', leaveToLobby);
$('btn-rematch').addEventListener('click', () => startMatch(spectate));
$('btn-touch-toggle').addEventListener('click', () => {
  forceTouch = !forceTouch;
  updateTouchVisibility();
});
$('btn-mute').addEventListener('click', () => {
  const muted = sound.toggleMute();
  $('btn-mute').textContent = muted ? 'Muted' : 'SFX';
});
$('btn-invite').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('btn-invite').textContent = 'Copied!';
    setTimeout(() => { $('btn-invite').textContent = 'Invite'; }, 1400);
  } catch {
    prompt('Share this link:', location.href);
  }
});

// Ollama Modal
const openOllama = () => $('ollama-modal').classList.remove('hidden');
$('btn-ollama-open').addEventListener('click', openOllama);
$('btn-lobby-ollama').addEventListener('click', openOllama);
$('btn-ollama-close').addEventListener('click', () => {
  ollama.setConfig({
    endpoint: $('ollama-url').value,
    model: $('ollama-model').value,
    enabled: $('ollama-enabled').checked
  });
  $('ollama-modal').classList.add('hidden');
});

$('btn-ollama-connect').addEventListener('click', async () => {
  ollama.setConfig({
    endpoint: $('ollama-url').value,
    model: $('ollama-model').value,
    enabled: $('ollama-enabled').checked
  });
  $('ollama-status').textContent = 'Connecting to Ollama...';
  const res = await ollama.testConnection();
  if (res.ok) {
    const sel = $('ollama-model');
    if (res.models.length > 0) {
      sel.innerHTML = res.models
        .map((m) => `<option value="${m}"${m === res.selected ? ' selected' : ''}>${m}</option>`)
        .join('');
    }
    $('ollama-status').textContent = `Connected! Using ${res.selected}. (${res.models.length} model(s) found)`;
  } else {
    $('ollama-status').textContent =
      `Could not reach Ollama (${res.error}). Check OLLAMA_ORIGINS and allow local/loopback network access if your browser prompts.`;
  }
});

// Preload animated lobby skirmish
syncBotRoster(state, [], 2);
requestAnimationFrame(loop);
