import {
  WORLD_W, WORLD_H, PLAYER_RADIUS, FLAG_RADIUS, PICKUP_RADIUS,
  MAX_SCORE, MATCH_SECONDS, PLAYER_SPEED, DASH_SPEED, DASH_DURATION,
  DASH_COOLDOWN, FIRE_COOLDOWN, BOOST_FIRE_MULT, BOOST_SPEED_MULT,
  BOOST_DURATION, RESPAWN_SECONDS, INVULN_SECONDS, PULSE_SPEED,
  PULSE_RANGE, PULSE_DAMAGE, FLAG_RETURN_SECONDS, BASES, SPAWNS,
  PICKUP_SPOTS, BOT_NAMES
} from './config.js';
import { clamp, dist, resolveCircleWalls, pointInObstacle } from './map.js';

export function createInitialState(teamSize = 3) {
  return {
    phase: 'playing',
    teamSize,
    timer: MATCH_SECONDS,
    winner: null,
    redScore: 0,
    blueScore: 0,
    players: {},
    projectiles: [],
    particles: [],
    pickups: PICKUP_SPOTS.map((p, idx) => ({
      id: `pk-${idx}`,
      x: p.x,
      y: p.y,
      active: true,
      respawn: 0
    })),
    flags: {
      red: { team: 'red', x: BASES.red.x, y: BASES.red.y, home: true, carrierId: null, dropTimer: 0 },
      blue: { team: 'blue', x: BASES.blue.x, y: BASES.blue.y, home: true, carrierId: null, dropTimer: 0 }
    },
    feed: [],
    nextProjId: 1,
    aiSource: 'auto'
  };
}

export function spawnPoint(team, index = 0) {
  const list = SPAWNS[team];
  return list[Math.abs(index) % list.length];
}

export function addOrUpdatePlayer(state, { id, name, team, isBot, role = 'attacker' }) {
  if (state.players[id]) {
    state.players[id].name = name;
    state.players[id].team = team;
    state.players[id].isBot = isBot;
    return state.players[id];
  }
  const teamCount = Object.values(state.players).filter((p) => p.team === team).length;
  const sp = spawnPoint(team, teamCount);
  state.players[id] = {
    id,
    name,
    team,
    isBot,
    x: sp.x,
    y: sp.y,
    vx: 0,
    vy: 0,
    aim: team === 'red' ? 0 : Math.PI,
    hp: 100,
    maxHp: 100,
    dashCd: 0,
    dashTimer: 0,
    fireCd: 0,
    respawnTimer: 0,
    invulnTimer: INVULN_SECONDS,
    boostTimer: 0,
    alive: true,
    carryingFlag: false,
    kills: 0,
    captures: 0,
    role,
    lastCallout: '',
    calloutTimer: 0
  };
  return state.players[id];
}

export function removePlayer(state, id) {
  const p = state.players[id];
  if (!p) return;
  if (p.carryingFlag) {
    const enemyTeam = p.team === 'red' ? 'blue' : 'red';
    const flag = state.flags[enemyTeam];
    if (flag.carrierId === id) {
      flag.carrierId = null;
      flag.dropTimer = FLAG_RETURN_SECONDS;
    }
  }
  delete state.players[id];
}

// Automatically keeps Red and Blue filled up to teamSize with bots
export function syncBotRoster(state, humansList, teamSize) {
  state.teamSize = teamSize;
  const humanIds = new Set(humansList.map((h) => h.id));

  // Ensure every real human exists
  for (const h of humansList) {
    addOrUpdatePlayer(state, { id: h.id, name: h.name, team: h.team, isBot: false });
  }

  // Remove humans that disconnected
  for (const p of Object.values(state.players)) {
    if (!p.isBot && !humanIds.has(p.id)) {
      removePlayer(state, p.id);
    }
  }

  const defaultRoles = ['attacker', 'defender', 'flanker', 'interceptor'];
  for (const team of ['red', 'blue']) {
    const teamHumans = Object.values(state.players).filter((p) => p.team === team && !p.isBot);
    const neededBots = Math.max(0, teamSize - teamHumans.length);
    const keepBotIds = new Set();

    for (let i = 0; i < neededBots; i++) {
      const botId = `bot-${team}-${i + 1}`;
      keepBotIds.add(botId);
      addOrUpdatePlayer(state, {
        id: botId,
        name: BOT_NAMES[team][i] || `${team.toUpperCase()}-${i + 1}`,
        team,
        isBot: true,
        role: defaultRoles[i % defaultRoles.length]
      });
    }

    for (const p of Object.values(state.players)) {
      if (p.isBot && p.team === team && !keepBotIds.has(p.id)) {
        removePlayer(state, p.id);
      }
    }
  }
}

export function pushFeed(state, text, team = 'neutral') {
  state.feed.unshift({ id: Date.now() + Math.random(), text, team });
  if (state.feed.length > 5) state.feed.length = 5;
}

function spawnParticles(state, x, y, color, count = 10, speed = 170) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random() * 0.75);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
      size: 3 + Math.random() * 4,
      color
    });
  }
  if (state.particles.length > 160) {
    state.particles.splice(0, state.particles.length - 160);
  }
}

function dropFlag(state, player) {
  if (!player.carryingFlag) return;
  player.carryingFlag = false;
  const enemy = player.team === 'red' ? 'blue' : 'red';
  const flag = state.flags[enemy];
  if (flag.carrierId === player.id) {
    flag.carrierId = null;
    flag.x = clamp(player.x, 40, WORLD_W - 40);
    flag.y = clamp(player.y, 40, WORLD_H - 40);
    flag.dropTimer = FLAG_RETURN_SECONDS;
    flag.home = false;
  }
}

function returnFlagHome(state, team) {
  const f = state.flags[team];
  if (f.carrierId && state.players[f.carrierId]) {
    state.players[f.carrierId].carryingFlag = false;
  }
  f.carrierId = null;
  f.x = BASES[team].x;
  f.y = BASES[team].y;
  f.home = true;
  f.dropTimer = 0;
}

export function stepGame(state, inputsById, dt, onEvent = () => {}) {
  if (state.phase !== 'playing') return;

  // Match timer
  state.timer = Math.max(0, state.timer - dt);
  if (state.timer <= 0) {
    state.phase = 'victory';
    state.winner = state.redScore > state.blueScore
      ? 'red'
      : state.blueScore > state.redScore ? 'blue' : 'draw';
    onEvent({ type: 'victory' });
    return;
  }

  // Update players
  const players = Object.values(state.players);
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.boostTimer = Math.max(0, p.boostTimer - dt);
    p.calloutTimer = Math.max(0, p.calloutTimer - dt);

    if (!p.alive) {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        const sp = spawnPoint(p.team, i);
        p.x = sp.x;
        p.y = sp.y;
        p.hp = p.maxHp;
        p.alive = true;
        p.invulnTimer = INVULN_SECONDS;
        p.vx = 0;
        p.vy = 0;
      }
      continue;
    }

    const inp = inputsById[p.id] || { mx: 0, my: 0, aim: p.aim, firing: false, dash: false };
    if (Number.isFinite(inp.aim)) p.aim = inp.aim;

    let mx = clamp(inp.mx || 0, -1, 1);
    let my = clamp(inp.my || 0, -1, 1);
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    if (inp.dash && p.dashCd <= 0) {
      p.dashCd = DASH_COOLDOWN;
      p.dashTimer = DASH_DURATION;
      const dx = mag > 0.1 ? mx : Math.cos(p.aim);
      const dy = mag > 0.1 ? my : Math.sin(p.aim);
      p.vx = dx * DASH_SPEED;
      p.vy = dy * DASH_SPEED;
      spawnParticles(state, p.x, p.y, p.team === 'red' ? '#fb7185' : '#38bdf8', 7, 140);
      onEvent({ type: 'dash', actorId: p.id });
    }

    if (p.dashTimer <= 0) {
      const carrySlow = p.carryingFlag ? 0.88 : 1.0;
      const boostMult = p.boostTimer > 0 ? BOOST_SPEED_MULT : 1.0;
      const speed = PLAYER_SPEED * carrySlow * boostMult;
      p.vx = mx * speed;
      p.vy = my * speed;
    }

    const resolved = resolveCircleWalls(p.x + p.vx * dt, p.y + p.vy * dt, PLAYER_RADIUS);
    p.x = resolved.x;
    p.y = resolved.y;

    // Gentle shield regen at home base
    if (dist(p.x, p.y, BASES[p.team].x, BASES[p.team].y) < 110 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 22 * dt);
    }

    // Fire energy pulse
    if (inp.firing && p.fireCd <= 0) {
      const cd = FIRE_COOLDOWN * (p.boostTimer > 0 ? BOOST_FIRE_MULT : 1);
      p.fireCd = cd;
      const ox = p.x + Math.cos(p.aim) * (PLAYER_RADIUS + 8);
      const oy = p.y + Math.sin(p.aim) * (PLAYER_RADIUS + 8);
      state.projectiles.push({
        id: state.nextProjId++,
        ownerId: p.id,
        team: p.team,
        x: ox,
        y: oy,
        vx: Math.cos(p.aim) * PULSE_SPEED,
        vy: Math.sin(p.aim) * PULSE_SPEED,
        distLeft: PULSE_RANGE
      });
      onEvent({ type: 'fire', actorId: p.id });
    }
  }

  // Pickups
  for (const pk of state.pickups) {
    if (!pk.active) {
      pk.respawn -= dt;
      if (pk.respawn <= 0) pk.active = true;
      continue;
    }
    for (const p of players) {
      if (p.alive && dist(p.x, p.y, pk.x, pk.y) < PLAYER_RADIUS + PICKUP_RADIUS) {
        pk.active = false;
        pk.respawn = 16;
        p.boostTimer = BOOST_DURATION;
        p.hp = Math.min(p.maxHp, p.hp + 40);
        spawnParticles(state, pk.x, pk.y, '#facc15', 14, 190);
        onEvent({ type: 'pickup', actorId: p.id });
        break;
      }
    }
  }

  // Projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    const stepX = pr.vx * dt;
    const stepY = pr.vy * dt;
    pr.x += stepX;
    pr.y += stepY;
    pr.distLeft -= Math.hypot(stepX, stepY);

    if (pr.distLeft <= 0 || pointInObstacle(pr.x, pr.y, 4)) {
      spawnParticles(state, pr.x, pr.y, pr.team === 'red' ? '#fb7185' : '#38bdf8', 4, 110);
      state.projectiles.splice(i, 1);
      continue;
    }

    let hit = false;
    for (const target of players) {
      if (!target.alive || target.team === pr.team || target.invulnTimer > 0) continue;
      if (dist(pr.x, pr.y, target.x, target.y) <= PLAYER_RADIUS + 6) {
        target.hp -= PULSE_DAMAGE;
        hit = true;
        spawnParticles(state, pr.x, pr.y, target.team === 'red' ? '#fb7185' : '#38bdf8', 6, 130);
        if (target.hp <= 0) {
          target.alive = false;
          target.hp = 0;
          target.respawnTimer = RESPAWN_SECONDS;
          dropFlag(state, target);
          const attacker = state.players[pr.ownerId];
          if (attacker) attacker.kills += 1;
          pushFeed(state, `${attacker ? attacker.name : pr.team.toUpperCase()} tagged ${target.name}`, pr.team);
          spawnParticles(state, target.x, target.y, target.team === 'red' ? '#f43f5e' : '#38bdf8', 18, 250);
          onEvent({ type: 'tag', actorId: pr.ownerId });
        } else {
          onEvent({ type: 'hit', actorId: pr.ownerId });
        }
        break;
      }
    }
    if (hit) state.projectiles.splice(i, 1);
  }

  // Flags & scoring
  for (const team of ['red', 'blue']) {
    const flag = state.flags[team];
    if (flag.carrierId) {
      const carrier = state.players[flag.carrierId];
      if (!carrier || !carrier.alive) {
        flag.carrierId = null;
        flag.dropTimer = FLAG_RETURN_SECONDS;
      } else {
        flag.x = carrier.x;
        flag.y = carrier.y;
        const capTeam = carrier.team;
        const homeFlag = state.flags[capTeam];
        if (homeFlag.home && dist(carrier.x, carrier.y, BASES[capTeam].x, BASES[capTeam].y) < 52) {
          if (capTeam === 'red') state.redScore += 1;
          else state.blueScore += 1;
          carrier.captures += 1;
          returnFlagHome(state, team);
          pushFeed(state, `${carrier.name} captured the ${team.toUpperCase()} Core!`, capTeam);
          spawnParticles(state, BASES[capTeam].x, BASES[capTeam].y, '#facc15', 26, 280);
          onEvent({ type: 'score', team: capTeam });

          if (state.redScore >= MAX_SCORE || state.blueScore >= MAX_SCORE) {
            state.phase = 'victory';
            state.winner = state.redScore >= MAX_SCORE ? 'red' : 'blue';
            onEvent({ type: 'victory' });
            return;
          }
        }
      }
    } else {
      if (!flag.home) {
        flag.dropTimer -= dt;
        if (flag.dropTimer <= 0) {
          returnFlagHome(state, team);
          pushFeed(state, `${team.toUpperCase()} Core returned to base.`, team);
        }
      }

      for (const p of players) {
        if (!p.alive || dist(p.x, p.y, flag.x, flag.y) > PLAYER_RADIUS + FLAG_RADIUS) continue;
        if (p.team === team && !flag.home) {
          returnFlagHome(state, team);
          pushFeed(state, `${p.name} returned the ${team.toUpperCase()} Core.`, team);
          onEvent({ type: 'pickup', actorId: p.id });
          break;
        }
        if (p.team !== team && !p.carryingFlag) {
          flag.carrierId = p.id;
          flag.home = false;
          flag.dropTimer = 0;
          p.carryingFlag = true;
          pushFeed(state, `${p.name} grabbed the ${team.toUpperCase()} Core!`, p.team);
          onEvent({ type: 'flag', actorId: p.id });
          break;
        }
      }
    }
  }

  // Particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
}

export function serializeSnapshot(state) {
  return {
    phase: state.phase,
    teamSize: state.teamSize,
    timer: state.timer,
    winner: state.winner,
    redScore: state.redScore,
    blueScore: state.blueScore,
    players: state.players,
    projectiles: state.projectiles,
    pickups: state.pickups,
    flags: state.flags,
    feed: state.feed,
    aiSource: state.aiSource
  };
}
