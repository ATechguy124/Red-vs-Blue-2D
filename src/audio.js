class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, endFreq, dur, type = 'triangle', gainPeak = 0.08) {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      gain.gain.setValueAtTime(gainPeak, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  play(eventName) {
    switch (eventName) {
      case 'fire': this.tone(620, 240, 0.09, 'sawtooth', 0.04); break;
      case 'dash': this.tone(240, 680, 0.14, 'sine', 0.07); break;
      case 'hit': this.tone(360, 160, 0.08, 'square', 0.045); break;
      case 'tag': this.tone(480, 90, 0.24, 'sawtooth', 0.09); break;
      case 'pickup': this.tone(520, 1040, 0.18, 'triangle', 0.08); break;
      case 'flag': this.tone(440, 880, 0.22, 'triangle', 0.09); break;
      case 'score':
        this.tone(523, 659, 0.16, 'triangle', 0.11);
        setTimeout(() => this.tone(659, 1046, 0.28, 'triangle', 0.11), 110);
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((n, i) => {
          setTimeout(() => this.tone(n, n * 1.02, 0.24, 'triangle', 0.1), i * 110);
        });
        break;
      default: break;
    }
  }
}

export const sound = new SoundEngine();
