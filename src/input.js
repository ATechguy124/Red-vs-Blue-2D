export class InputController {
  constructor(canvas, touchElements) {
    this.canvas = canvas;
    this.els = touchElements;
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.mouseActive = false;

    this.moveVec = { x: 0, y: 0 };
    this.aimVec = { x: 0, y: 0 };
    this.movePointerId = null;
    this.aimPointerId = null;
    this.touchDashQueued = false;
    this.keyDashQueued = false;
    this.lastAimAngle = 0;

    this.bindEvents();
  }

  static isTouchDevice() {
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0
    );
  }

  bindEvents() {
    this._onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      const code = e.code;
      this.keys.add(code);
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        this.keyDashQueued = true;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onPointerMoveCanvas = (e) => {
      if (e.pointerType === 'touch') return;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.mouseActive = true;
    };
    this._onPointerDownCanvas = (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.mouseDown = true;
      this.mouseActive = true;
    };
    this._onPointerUpWindow = () => { this.mouseDown = false; };
    this._onBlur = () => {
      this.keys.clear();
      this.mouseDown = false;
      this.resetTouch();
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('pointermove', this._onPointerMoveCanvas);
    this.canvas.addEventListener('pointerdown', this._onPointerDownCanvas);
    window.addEventListener('pointerup', this._onPointerUpWindow);

    this.bindStick(this.els.joyMove, this.els.joyMoveKnob, 'move');
    this.bindStick(this.els.joyAim, this.els.joyAimKnob, 'aim');

    this._onDashDown = (e) => {
      e.preventDefault();
      this.touchDashQueued = true;
    };
    this.els.dashBtn.addEventListener('pointerdown', this._onDashDown);
  }

  bindStick(padEl, knobEl, kind) {
    const maxDist = 40;
    const updateFromEvent = (e) => {
      const rect = padEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > maxDist) {
        dx = (dx / len) * maxDist;
        dy = (dy / len) * maxDist;
      }
      knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
      const nx = dx / maxDist;
      const ny = dy / maxDist;
      if (kind === 'move') this.moveVec = { x: nx, y: ny };
      else this.aimVec = { x: nx, y: ny };
    };

    padEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      padEl.setPointerCapture(e.pointerId);
      if (kind === 'move') this.movePointerId = e.pointerId;
      else this.aimPointerId = e.pointerId;
      updateFromEvent(e);
    });

    padEl.addEventListener('pointermove', (e) => {
      const activeId = kind === 'move' ? this.movePointerId : this.aimPointerId;
      if (e.pointerId !== activeId) return;
      updateFromEvent(e);
    });

    const release = (e) => {
      const activeId = kind === 'move' ? this.movePointerId : this.aimPointerId;
      if (e.pointerId !== activeId) return;
      if (kind === 'move') {
        this.movePointerId = null;
        this.moveVec = { x: 0, y: 0 };
      } else {
        this.aimPointerId = null;
        this.aimVec = { x: 0, y: 0 };
      }
      knobEl.style.transform = 'translate(0, 0)';
    };

    padEl.addEventListener('pointerup', release);
    padEl.addEventListener('pointercancel', release);
  }

  resetTouch() {
    this.moveVec = { x: 0, y: 0 };
    this.aimVec = { x: 0, y: 0 };
    this.movePointerId = null;
    this.aimPointerId = null;
    this.els.joyMoveKnob.style.transform = 'translate(0, 0)';
    this.els.joyAimKnob.style.transform = 'translate(0, 0)';
  }

  sample(player, screenToWorld) {
    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;

    if (Math.hypot(this.moveVec.x, this.moveVec.y) > 0.12) {
      mx = this.moveVec.x;
      my = this.moveVec.y;
    }

    let aim = this.lastAimAngle;
    let firing = this.mouseDown || this.keys.has('KeyJ') || this.keys.has('Enter');

    const aimMag = Math.hypot(this.aimVec.x, this.aimVec.y);
    if (aimMag > 0.25) {
      aim = Math.atan2(this.aimVec.y, this.aimVec.x);
      firing = true;
    } else if (this.mouseActive && player) {
      const wp = screenToWorld(this.mouseX, this.mouseY);
      aim = Math.atan2(wp.y - player.y, wp.x - player.x);
    } else if (Math.hypot(mx, my) > 0.2) {
      aim = Math.atan2(my, mx);
    }

    this.lastAimAngle = aim;
    const dash = this.keyDashQueued || this.touchDashQueued;
    this.keyDashQueued = false;
    this.touchDashQueued = false;

    return { mx, my, aim, firing, dash };
  }
}
