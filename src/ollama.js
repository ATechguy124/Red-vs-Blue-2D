const VALID_ROLES = new Set(['attacker', 'defender', 'interceptor', 'flanker']);

const ORDER_SCHEMA = {
  type: 'object',
  properties: {
    orders: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          role: { type: 'string', enum: ['attacker', 'defender', 'interceptor', 'flanker'] },
          callout: { type: 'string' }
        },
        required: ['id', 'role']
      }
    }
  },
  required: ['orders']
};

export class OllamaCommander {
  constructor() {
    this.endpoint = 'http://localhost:11434';
    this.model = 'llama3.2:3b';
    this.enabled = true;
    this.connected = false;
    this.busy = false;
    this.models = [];
    this.lastError = '';
  }

  setConfig({ endpoint, model, enabled }) {
    if (endpoint) this.endpoint = endpoint.trim().replace(/\/+$/, '');
    if (model) this.model = model;
    if (typeof enabled === 'boolean') this.enabled = enabled;
  }

  // Triggered explicitly by a user click so browsers prompt cleanly for loopback access
  async testConnection() {
    this.lastError = '';
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${this.endpoint}/api/tags`, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      this.models = Array.isArray(data.models) ? data.models.map((m) => m.name) : [];
      this.connected = true;
      if (this.models.length > 0 && !this.models.includes(this.model)) {
        this.model = this.models[0];
      }
      return { ok: true, models: this.models, selected: this.model };
    } catch (err) {
      this.connected = false;
      this.lastError = err?.message || 'Connection failed';
      return { ok: false, error: this.lastError };
    }
  }

  async requestTactics(state) {
    if (!this.enabled || !this.connected || this.busy) return null;

    const bots = Object.values(state.players).filter((p) => p.isBot);
    if (bots.length === 0) return null;

    this.busy = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);

    try {
      const summary = {
        score: { red: state.redScore, blue: state.blueScore },
        timeLeftSec: Math.round(state.timer),
        redFlagHome: state.flags.red.home,
        blueFlagHome: state.flags.blue.home,
        bots: bots.map((b) => ({
          id: b.id,
          team: b.team,
          hp: Math.round(b.hp),
          carryingFlag: b.carryingFlag,
          role: b.role
        }))
      };

      const res = await fetch(`${this.endpoint}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          stream: false,
          format: ORDER_SCHEMA,
          options: { temperature: 0.3 },
          messages: [
            {
              role: 'system',
              content: 'You are the tactical AI commander for a Red vs Blue Capture the Flag arena game. Assign each bot a role (attacker, defender, interceptor, flanker) and optionally a short radio callout (max 5 words). Reply with JSON matching the schema.'
            },
            {
              role: 'user',
              content: JSON.stringify(summary)
            }
          ]
        })
      });

      clearTimeout(timer);
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const payload = await res.json();
      const text = payload?.message?.content || '';
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.orders)) return null;

      return parsed.orders
        .filter((o) => o && typeof o.id === 'string' && VALID_ROLES.has(o.role))
        .map((o) => ({
          id: o.id,
          role: o.role,
          callout: typeof o.callout === 'string' ? o.callout.slice(0, 42).trim() : ''
        }));
    } catch (err) {
      clearTimeout(timer);
      this.lastError = err?.message || 'Inference failed';
      return null;
    } finally {
      this.busy = false;
    }
  }
}
