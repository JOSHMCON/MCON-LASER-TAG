// Live link between phones. Messages go through public MQTT relays over secure WebSockets, so it works on any
// mix of Wi-Fi and cellular. Everything is encrypted (AES-GCM) with a key made from the secret in the invite link,
// which stays after the # and is never sent to any server.
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://mqtt-dashboard.com:8884/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const AL = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export const newRoom = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => AL[b % AL.length]).join('');
export const cleanRoom = r => (/^[A-Z0-9]{8,24}$/.test(r = String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '')) ? r : '');
const enc = new TextEncoder(), dec = new TextDecoder();

export class Net {
  constructor(id, onMsg, onState) { this.id = id; this.onMsg = onMsg; this.onState = onState; this.seq = Date.now() * 100; this.seen = new Map(); this.clients = []; this.queue = []; this.chain = Promise.resolve(); }
  get up() { return this.clients.filter(c => c.ready).length; }
  async join(room) {
    this.leave(); this.room = room; const gen = this.gen = {};
    const base = await crypto.subtle.importKey('raw', enc.encode(room), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('mcon-laser-tag'), iterations: 150000 }, base, 384));
    const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    if (this.gen !== gen) return;
    this.key = key; this.topic = 'mcon-lt/1/' + Array.from(bits.slice(32), b => b.toString(16).padStart(2, '0')).join('');
    for (const url of RELAYS) {
      const c = window.mqtt.connect(url, { clientId: 'mlt' + Math.random().toString(36).slice(2, 12), clean: true, keepalive: 20, reconnectPeriod: 2500, connectTimeout: 8000, protocolVersion: 4 });
      const e = { c, ready: false }; this.clients.push(e);
      c.on('connect', () => c.subscribe(this.topic, { qos: 0 }, err => { if (!err && this.gen === gen) { e.ready = true; this.flush(); this.onState(this.up); } }));
      c.on('close', () => { if (e.ready) { e.ready = false; this.onState(this.up); } });
      c.on('error', () => {});
      c.on('message', (t, data) => { if (this.gen === gen) this.chain = this.chain.then(() => this.receive(data)).catch(() => {}); });
    }
  }
  leave() { this.gen = null; for (const e of this.clients) { e.ready = false; try { e.c.end(true); } catch (_) {} } this.clients = []; this.queue = []; this.seen.clear(); this.key = null; }
  // a phone coming back from the lock screen has dead sockets that still look open
  wake() { for (const e of this.clients) if (!e.ready) try { e.c.reconnect(); } catch (_) {} }
  send(m) {
    if (!this.key) return;
    const body = JSON.stringify({ ...m, f: this.id, q: ++this.seq }), key = this.key;
    this.out = (this.out || Promise.resolve()).then(async () => {
      const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(body)));
      const p = new Uint8Array(12 + ct.length); p.set(iv); p.set(ct, 12);
      if (this.up) this.publish(p); else if (m.t !== 's') this.queue.push(p);
    }).catch(() => {});
  }
  publish(p) { for (const e of this.clients) if (e.ready) try { e.c.publish(this.topic, window.mqtt.Buffer ? window.mqtt.Buffer.from(p) : p, { qos: 0 }); } catch (_) {} }
  flush() { const q = this.queue.splice(0); q.slice(-40).forEach(p => this.publish(p)); }
  async receive(data) {
    const u = new Uint8Array(data); if (u.length < 30 || u.length > 20000 || !this.key) return;
    let m; try { m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, this.key, u.slice(12)))); } catch (_) { return; }
    if (!m || typeof m.f !== 'string' || m.f === this.id || !/^[a-z0-9]{6,16}$/.test(m.f)) return;
    // the same message arrives once per relay: keep the first copy
    let s = this.seen.get(m.f); if (!s) this.seen.set(m.f, s = new Set());
    if (s.has(m.q)) return; s.add(m.q); if (s.size > 400) s.delete(s.values().next().value);
    this.onMsg(m);
  }
}
