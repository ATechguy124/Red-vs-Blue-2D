import { BASES, WORLD_W, WORLD_H } from './config.js';
import { dist, hasLineOfSight, pointInObstacle, clamp } from './map.js';

function steerAroundObstacles(x, y, tx, ty) {
  const baseAngle = Math.atan2(ty - y, tx - x);
  const probeDist = 52;
  if (!pointInObstacle(x + Math.cos(baseAngle) * probeDist, y + Math.sin(baseAngle) * probeDist, 24)) {
    return baseAngle;
  }

  // Try side angles to slide cleanly past cover walls
  const offsets = [0.6, -0.6, 1.15, -1.15, 1.75, -1.75, 2.35, -2.35];
  for (const off of offsets) {
    const a = baseAngle + off;
    if (!pointInObstacle(x + Math.cos(a) * probeDist, y + Math.sin(a) * probeDist, 24)) {
      return a;
    }
  }
  return baseAngle + Math.PI;
}

export function computeBotInputs(state, timeSec) {
  const inputs = {};
  const players = Object.values(state.players);

  for (const bot of players) {
    if (!bot.isBot || !bot.alive) continue;

    const enemyTeam = bot.team === 'red' ? 'blue' : 'red';
    const ownFlag = state.flags[bot.team];
    const enemyFlag = state.flags[enemyTeam];
    const enemies = players.filter((p) => p.team === enemyTeam && p.alive);
    const allies = players.filter((p) => p.team === bot.team && p.alive && p.id !== bot.id);

    // Find closest visible enemy for aiming
    let targetEnemy = null;
    let bestEnemyDist = Infinity;
    for (const e of enemies) {
      const d = dist(bot.x, bot.y, e.x, e.y);
      if (d < bestEnemyDist) {
        bestEnemyDist = d;
        targetEnemy = e;
      }
    }

    // Choose tactical destination from Ollama-assigned (or fallback) role
    let tx = enemyFlag.x;
    let ty = enemyFlag.y;

    if (bot.carryingFlag) {
      // Sprint home with the captured core
      tx = BASES[bot.team].x;
      ty = BASES[bot.team].y;
    } else if (ownFlag.carrierId && (bot.role === 'interceptor' || bot.role === 'defender')) {
      // Chase whoever stole our core
      const thief = state.players[ownFlag.carrierId];
      if (thief && thief.alive) {
        tx = thief.x;
        ty = thief.y;
      }
    } else if (!ownFlag.home && bot.role !== 'attacker') {
      tx = ownFlag.x;
      ty = ownFlag.y;
    } else if (bot.role === 'defender') {
      tx = BASES[bot.team].x + (bot.team === 'red' ? 140 : -140);
      ty = BASES[bot.team].y + Math.sin(timeSec * 1.4) * 150;
    } else if (bot.role === 'flanker') {
      const topLane = bot.id.endsWith('2') || bot.id.endsWith('4');
      const laneY = topLane ? 115 : WORLD_H - 115;
      tx = Math.abs(bot.x - enemyFlag.x) > 350 ? WORLD_W * 0.5 : enemyFlag.x;
      ty = Math.abs(bot.x - enemyFlag.x) > 350 ? laneY : enemyFlag.y;
    } else if (bot.role === 'interceptor' && targetEnemy) {
      tx = targetEnemy.x;
      ty = targetEnemy.y;
    } else {
      // Grab active pickup if nearby and healthy
      const closePickup = state.pickups.find(
        (pk) => pk.active && dist(bot.x, bot.y, pk.x, pk.y) < 170
      );
      if (closePickup && bot.boostTimer <= 0) {
        tx = closePickup.x;
        ty = closePickup.y;
      }
    }

    const moveAngle = steerAroundObstacles(bot.x, bot.y, tx, ty);
    let mx = Math.cos(moveAngle);
    let my = Math.sin(moveAngle);

    // Gentle separation from nearby allies
    for (const a of allies) {
      const d = dist(bot.x, bot.y, a.x, a.y);
      if (d > 1 && d < 64) {
        mx += ((bot.x - a.x) / d) * 0.45;
        my += ((bot.y - a.y) / d) * 0.45;
      }
    }

    // Add light strafing when fighting
    let firing = false;
    let aim = moveAngle;
    if (targetEnemy && bestEnemyDist < 510 && hasLineOfSight(bot.x, bot.y, targetEnemy.x, targetEnemy.y)) {
      const lead = clamp(bestEnemyDist / 680, 0, 0.35);
      const px = targetEnemy.x + targetEnemy.vx * lead;
      const py = targetEnemy.y + targetEnemy.vy * lead;
      aim = Math.atan2(py - bot.y, px - bot.x);
      firing = true;
      if (bestEnemyDist < 260 && !bot.carryingFlag) {
        const strafe = aim + (Math.sin(timeSec * 3 + bot.x * 0.01) > 0 ? 1.45 : -1.45);
        mx += Math.cos(strafe) * 0.55;
        my += Math.sin(strafe) * 0.55;
      }
    }

    const mLen = Math.hypot(mx, my);
    if (mLen > 0.01) { mx /= mLen; my /= mLen; }

    const shouldDash = bot.dashCd <= 0 && (
      (bot.carryingFlag && bestEnemyDist < 220) ||
      (bestEnemyDist > 260 && bestEnemyDist < 420 && Math.random() < 0.01)
    );

    inputs[bot.id] = { mx, my, aim, firing, dash: shouldDash };
  }

  return inputs;
}

// Fast built-in heuristic commander used when Ollama is offline
export function applyHeuristicOrders(state) {
  for (const team of ['red', 'blue']) {
    const bots = Object.values(state.players).filter((p) => p.isBot && p.team === team);
    const enemyFlagStolen = !state.flags[team].home;
    bots.forEach((b, idx) => {
      if (b.carryingFlag) b.role = 'attacker';
      else if (enemyFlagStolen && idx === 0) b.role = 'interceptor';
      else if (idx === 0) b.role = 'attacker';
      else if (idx === 1) b.role = 'defender';
      else if (idx === 2) b.role = 'flanker';
      else b.role = 'interceptor';
    });
  }
}
