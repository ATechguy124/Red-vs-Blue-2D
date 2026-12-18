import { WORLD_W, WORLD_H, OBSTACLES, BASES, PLAYER_RADIUS, FLAG_RADIUS, COLORS } from './config.js';

export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = { scale: 1, ox: 0, oy: 0, w: 1, h: 1 };
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scale = Math.min(w / WORLD_W, h / WORLD_H);
    this.view = {
      scale,
      ox: (w - WORLD_W * scale) / 2,
      oy: (h - WORLD_H * scale) / 2,
      w,
      h
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.view.ox) / this.view.scale,
      y: (sy - this.view.oy) / this.view.scale
    };
  }

  render(state, localId, timeSec) {
    const ctx = this.ctx;
    const { scale, ox, oy, w, h } = this.view;

    ctx.fillStyle = '#060a14';
    ctx.fillRect(0, 0, w, h);

    if (!state) return;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // Arena floor & team territory tint
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    const leftGrad = ctx.createLinearGradient(0, 0, WORLD_W / 2, 0);
    leftGrad.addColorStop(0, 'rgba(244, 63, 94, 0.14)');
    leftGrad.addColorStop(1, 'rgba(244, 63, 94, 0.01)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, WORLD_W / 2, WORLD_H);

    const rightGrad = ctx.createLinearGradient(WORLD_W, 0, WORLD_W / 2, 0);
    rightGrad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    rightGrad.addColorStop(1, 'rgba(56, 189, 248, 0.01)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(WORLD_W / 2, 0, WORLD_W / 2, WORLD_H);

    // Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD_W; x += 80) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_H); ctx.stroke();
    }
    for (let y = 0; y <= WORLD_H; y += 80) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); ctx.stroke();
    }

    // Center divider
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.moveTo(WORLD_W / 2, 0);
    ctx.lineTo(WORLD_W / 2, WORLD_H);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arena border
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, WORLD_W - 10, WORLD_H - 10);

    // Base rings
    for (const team of ['red', 'blue']) {
      const b = BASES[team];
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x, b.y, 76, 0, Math.PI * 2);
      ctx.fillStyle = team === 'red' ? 'rgba(244, 63, 94, 0.12)' : 'rgba(56, 189, 248, 0.12)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS[team];
      ctx.stroke();
      ctx.restore();
    }

    // Pickups
    for (const pk of state.pickups || []) {
      if (!pk.active) continue;
      const pulse = 1 + Math.sin(timeSec * 5) * 0.16;
      ctx.save();
      ctx.translate(pk.x, pk.y);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.beginPath(); ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Cover walls
    for (const r of OBSTACLES) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.fillRect(r.x + 6, r.y + 8, r.w, r.h);
      ctx.fillStyle = COLORS.wall;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = COLORS.wallStroke;
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }

    // Flags (Prism Cores)
    for (const team of ['red', 'blue']) {
      const f = state.flags[team];
      if (!f || f.carrierId) continue;
      this.drawFlag(ctx, f.x, f.y, team, timeSec);
    }

    // Energy pulses
    for (const pr of state.projectiles || []) {
      ctx.fillStyle = COLORS[pr.team];
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Players
    for (const p of Object.values(state.players || {})) {
      if (!p.alive) continue;
      const isSelf = p.id === localId;
      ctx.save();
      ctx.translate(p.x, p.y);

      if (p.invulnTimer > 0 && Math.floor(timeSec * 12) % 2 === 0) {
        ctx.globalAlpha = 0.55;
      }

      // Self ring
      if (isSelf) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, PLAYER_RADIUS + 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Boost halo
      if (p.boostTimer > 0) {
        ctx.strokeStyle = COLORS.gold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, PLAYER_RADIUS + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Blaster barrel
      ctx.save();
      ctx.rotate(p.aim);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(8, -5, 22, 10);
      ctx.restore();

      // Body
      ctx.fillStyle = COLORS[p.team];
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Carried core pennant
      if (p.carryingFlag) {
        const enemy = p.team === 'red' ? 'blue' : 'red';
        this.drawFlag(ctx, 0, -34, enemy, timeSec, 0.72);
      }

      // Health / Shield bar
      const bw = 42;
      const bh = 5;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
      ctx.fillRect(-bw / 2, PLAYER_RADIUS + 6, bw, bh);
      ctx.fillStyle = p.hp > 35 ? COLORS[`${p.team}Light`] : '#facc15';
      ctx.fillRect(-bw / 2, PLAYER_RADIUS + 6, bw * Math.max(0, p.hp / p.maxHp), bh);

      // Name & role
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      const label = p.isBot ? `${p.name} [${p.role.slice(0, 3).toUpperCase()}]` : p.name;
      ctx.fillText(label, 0, -PLAYER_RADIUS - 10);

      // Bot radio callout bubble
      if (p.calloutTimer > 0 && p.lastCallout) {
        ctx.font = '600 12px system-ui, sans-serif';
        const tw = ctx.measureText(p.lastCallout).width + 14;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(-tw / 2, -PLAYER_RADIUS - 44, tw, 20);
        ctx.strokeStyle = COLORS[p.team];
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-tw / 2, -PLAYER_RADIUS - 44, tw, 20);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(p.lastCallout, 0, -PLAYER_RADIUS - 30);
      }

      ctx.restore();
    }

    // Particles
    for (const pt of state.particles || []) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    this.drawMinimap(ctx, state, w, h);
  }

  drawFlag(ctx, x, y, team, timeSec, s = 1) {
    const bob = Math.sin(timeSec * 4) * 3;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(s, s);
    ctx.rotate(timeSec * 1.1);
    ctx.fillStyle = COLORS[team];
    ctx.beginPath();
    ctx.moveTo(0, -FLAG_RADIUS);
    ctx.lineTo(FLAG_RADIUS * 0.85, 0);
    ctx.lineTo(0, FLAG_RADIUS);
    ctx.lineTo(-FLAG_RADIUS * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  drawMinimap(ctx, state, vw, vh) {
    if (vw < 500) return; // keep small phone screens uncluttered
    const mw = 160;
    const mh = 96;
    const mx = (vw - mw) / 2;
    const my = vh - mh - 14;
    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 12, 24, 0.72)';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx, my, mw, mh);

    ctx.fillStyle = '#334155';
    for (const r of OBSTACLES) {
      ctx.fillRect(mx + r.x * sx, my + r.y * sy, r.w * sx, r.h * sy);
    }

    for (const p of Object.values(state.players || {})) {
      if (!p.alive) continue;
      ctx.fillStyle = COLORS[p.team];
      ctx.beginPath();
      ctx.arc(mx + p.x * sx, my + p.y * sy, p.carryingFlag ? 4 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const team of ['red', 'blue']) {
      const f = state.flags[team];
      if (!f || f.carrierId) continue;
      ctx.fillStyle = COLORS.gold;
      ctx.fillRect(mx + f.x * sx - 2, my + f.y * sy - 2, 4, 4);
    }
    ctx.restore();
  }
}
