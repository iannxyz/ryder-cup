// Shared scores. Talks to Firebase's plain web interface: a live stream to read, one small PUT per hole to write.
//
// How a score is kept safe:
//  - Every tap is written to this phone first, then sent, and only forgotten once the database has it.
//  - Every saved hole has a version number and the database refuses a write that is not exactly one version on.
//    So a phone coming back from no signal cannot quietly overwrite a newer entry: the player is asked instead.
class Store {
  constructor(db, key, onChange) {
    Object.assign(this, { url: `${db}/events/${encodeURIComponent(key)}`, pre: `rc:${key}:`, onChange });
    this.out = {};            // unsent holes, "f1/h3" -> {r, v, id, prev, conflict?}
    this.cfg = {};            // unsent setup changes, path -> value
    this.remote = null; this.loaded = false; this.denied = false; this.failed = false;
    this.storageOk = true; this.heard = 0; this.synced = 0; this.wait = 2000;
    this.readLocal();
    addEventListener('storage', e => { if (!e.key || e.key.startsWith(this.pre)) { this.readLocal(); onChange(); } });
    const wake = () => { if (document.visibilityState === 'visible') { this.connect(); this.flushSoon(0); } };
    document.addEventListener('visibilitychange', wake); addEventListener('online', wake); addEventListener('pageshow', e => e.persisted && wake());
    addEventListener('offline', () => { this.heard = 0; onChange(); });
    setInterval(() => this.tick(), 10000);
    this.connect(); this.flushSoon(0);
  }
  // ---- this phone's copy
  readLocal() {
    try {
      const c = JSON.parse(localStorage.getItem(this.pre + 'cache') || 'null');
      if (c && c.at > this.synced) { this.remote = c.data; this.synced = c.at; this.loaded = true; }
      const out = {};
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i);
        if (k.startsWith(this.pre + 'out:')) out[k.slice(this.pre.length + 4)] = JSON.parse(localStorage.getItem(k)); }
      if (this.storageOk) { this.out = out; this.cfg = JSON.parse(localStorage.getItem(this.pre + 'cfg') || '{}'); }
    } catch { this.storageOk = false; }
  }
  put(k, v) { try { v == null ? localStorage.removeItem(this.pre + k) : localStorage.setItem(this.pre + k, JSON.stringify(v)); } catch { this.storageOk = false; } }
  setOut(k, e) { if (e) this.out[k] = e; else delete this.out[k]; this.put('out:' + k, e); }
  // ---- reading
  get live() { return Date.now() - this.heard < 45000; }
  connect() {
    this.es?.close();
    const es = this.es = new EventSource(this.url + '.json');
    const on = patch => e => { const { path, data } = JSON.parse(e.data); this.hear(); this.apply(path, data, patch); };
    es.addEventListener('put', on(false)); es.addEventListener('patch', on(true));
    es.addEventListener('keep-alive', () => this.hear());
    es.addEventListener('cancel', () => { this.heard = 0; this.pull(); });
    es.onerror = () => { this.heard = 0; this.onChange(); this.pull(); };
  }
  hear() { const was = this.live; this.heard = Date.now(); if (!was) { this.wait = 2000; this.flushSoon(0); this.onChange(); } }
  async pull() {
    if (this.pulling) return; this.pulling = true;
    try {
      const r = await this.req('GET', '.json');
      this.denied = r.status === 401 || r.status === 403;
      if (r.ok) { this.apply('/', await r.json(), false); this.wait = 2000; this.flushSoon(0); }
      this.onChange();
    } catch {} finally { this.pulling = false; }
  }
  tick() {
    if (document.visibilityState !== 'visible') return;
    if (!this.live) { this.pull(); if (this.es.readyState === 2) this.connect(); }
    if (this.pending) this.flushSoon(0);
    this.onChange();
  }
  apply(path, data, patch) {
    const root = { v: structuredClone(this.remote) };
    const set = (p, val) => { const ks = ['v', ...p.split('/').filter(Boolean)]; let o = root;
      for (const k of ks.slice(0, -1)) o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {};
      if (val === null) delete o[ks.at(-1)]; else o[ks.at(-1)] = val; };
    if (patch) for (const [k, val] of Object.entries(data)) set(path + '/' + k, val); else set(path, data);
    this.remote = root.v ?? null; this.loaded = true; this.denied = false; this.synced = Date.now();
    this.put('cache', { data: this.remote, at: this.synced });
    for (const [k, e] of Object.entries(this.out)) if (this.saved(k)?.id === e.id) this.setOut(k, null);
    this.onChange();
  }
  saved(k) { const [m, h] = k.split('/'); return this.remote?.scores?.[m]?.[h] || null; }
  // What to show: the shared data with this phone's unsent changes on top.
  config() {
    const c = structuredClone(this.remote?.config || {});
    for (const [p, val] of Object.entries(this.cfg)) { const ks = p.split('/'); let o = c;
      for (const k of ks.slice(0, -1)) o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {};
      if (val === null) delete o[ks.at(-1)]; else o[ks.at(-1)] = val; }
    return c;
  }
  hole(m, h) { const k = `${m}/h${h}`, e = this.out[k], r = (e || this.saved(k))?.r; return r && r !== 'x' ? r : null; }
  isPending(m, h) { return !!this.out[`${m}/h${h}`]; }
  get conflicts() { return Object.entries(this.out).filter(([, e]) => e.conflict).map(([k, e]) => ({ k, mine: e.r, theirs: e.conflict.r })); }
  get pendingHoles() { return Object.values(this.out).filter(e => !e.conflict).length; }
  get pending() { return this.pendingHoles + Object.keys(this.cfg).length; }
  // ---- writing
  score(m, h, r) {                       // r: 'a' | 'b' | 'h' | 'x' (cleared)
    const k = `${m}/h${h}`, p = this.out[k], s = this.saved(k), landed = p && s && [p.id, ...p.prev].includes(s.id);
    if (!p && (s?.r || 'x') === r) return;
    this.setOut(k, { r, v: p && !landed ? p.v : (s?.v || 0) + 1, prev: p ? [...p.prev, p.id].slice(-20) : [], id: Store.id() });
    this.onChange(); this.flushSoon(0);
  }
  resolve(k, useMine) {
    const e = this.out[k]; if (!e?.conflict) return;
    this.setOut(k, useMine ? { r: e.r, v: e.conflict.v + 1, prev: e.prev, id: e.id } : null);
    this.onChange(); this.flushSoon(0);
  }
  // Firebase refuses an update that names both a thing and something inside it, so overlapping unsent changes are folded together.
  setup(changes) {
    for (const [k, v] of Object.entries(changes)) {
      for (const p of Object.keys(this.cfg)) if (p.startsWith(k + '/')) delete this.cfg[p];
      const up = Object.keys(this.cfg).find(p => k.startsWith(p + '/'));
      if (!up) { this.cfg[k] = v; continue; }
      const top = structuredClone(this.cfg[up]) || {}, ks = k.slice(up.length + 1).split('/'); let o = top;
      for (const x of ks.slice(0, -1)) o = o[x] = o[x] && typeof o[x] === 'object' ? o[x] : {};
      if (v === null) delete o[ks.at(-1)]; else o[ks.at(-1)] = v;
      this.cfg[up] = top;
    }
    this.put('cfg', this.cfg); this.onChange(); this.flushSoon(0);
  }
  flushSoon(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), ms); }
  async flush() {
    if (this.busy) { this.again = true; return; }
    this.busy = true; this.again = false; let ok = true;
    try {
      if (Object.keys(this.cfg).length) {
        const sent = { ...this.cfg }, r = await this.req('PATCH', '/config.json', sent);
        if (!r.ok) throw new Error('setup ' + r.status);
        this.apply('/config', sent, true);
        for (const k in sent) if (this.cfg[k] === sent[k]) delete this.cfg[k];
        this.put('cfg', Object.keys(this.cfg).length ? this.cfg : null);
      }
      for (const k of Object.keys(this.out)) if (this.out[k] && !this.out[k].conflict) await this.send(k);
      this.failed = false; this.wait = 2000;
    } catch (e) { ok = false; if (e.refused) this.failed = true; }
    this.busy = false; this.onChange();
    if (this.again) this.flushSoon(0);
    else if (!ok) { this.flushSoon(this.wait); this.wait = Math.min(this.wait * 2, 30000); }
  }
  async send(k) {
    const e = this.out[k], path = `/scores/${k}.json`, body = { r: e.r, v: e.v, id: e.id };
    const r = await this.req('PUT', path, body);
    if (r.ok) { if ((this.saved(k)?.v || 0) < e.v) this.apply('/scores/' + k, body, false); if (this.out[k]?.id === e.id) this.setOut(k, null); return; }
    if (r.status !== 401 && r.status !== 403) throw new Error('score ' + r.status);
    // Refused: either someone else saved this hole first, or our earlier try did arrive and only the reply was lost.
    const g = await this.req('GET', path); if (!g.ok) throw Object.assign(new Error('refused'), { refused: true });
    const s = await g.json(), v = s?.v || 0;
    this.apply('/scores/' + k, s, false);
    if (this.out[k]?.id !== e.id) { this.again = true; return; }        // saved after all, or tapped again meanwhile
    if (s && s.r === e.r) return this.setOut(k, null);                  // both phones agree
    if (e.prev.includes(s?.id) || !s) {
      if (v + 1 === e.v) throw Object.assign(new Error('refused'), { refused: true });
      this.setOut(k, { ...e, v: v + 1 }); this.again = true; return;
    }
    if (v + 1 === e.v) throw Object.assign(new Error('refused'), { refused: true });
    this.setOut(k, { ...e, conflict: { r: s.r, v } });
  }
  async req(method, path, body) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
    try { const r = await fetch(this.url + path, { method, body: body && JSON.stringify(body), signal: c.signal, cache: 'no-store' });
      const text = await r.text(); return { ok: r.ok, status: r.status, json: async () => JSON.parse(text) }; }
    finally { clearTimeout(t); }
  }
  static id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
}
globalThis.Store = Store;
