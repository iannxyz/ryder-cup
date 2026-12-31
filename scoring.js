// Match play rules. No page or network code, so it can be tested alone.
(() => {
  // holes: 'a' | 'b' | 'h' | null per hole. first: number of the first hole (10 on the back nine).
  function matchStatus(holes, length, first = 1) {
    let up = 0, played = 0, last = -1, winner = null, endIndex = null, text = '';
    for (let i = 0; i < length; i++) {
      const r = holes[i];
      if (r !== 'a' && r !== 'b' && r !== 'h') continue;
      played++; last = i;
      if (r === 'a') up++; else if (r === 'b') up--;
      if (played !== i + 1) continue;            // an earlier hole is missing: no result yet
      const left = length - 1 - i, lead = Math.abs(up);
      if (lead > left) { winner = up > 0 ? 'a' : 'b'; text = left ? `${lead}&${left}` : `${lead} UP`; }
      else if (!left) { winner = 'h'; text = 'Halved'; }
      if (winner) { endIndex = i; break; }
    }
    const final = winner !== null, missing = [];
    if (!final) for (let i = 0; i < last; i++) if (!['a', 'b', 'h'].includes(holes[i])) missing.push(i);
    if (!final) {
      text = up ? `${Math.abs(up)} UP` : 'All square';
      if (!played) text = 'Not started';
      else if (missing.length === 1) text += `, hole ${missing[0] + first} missing`;
      else if (missing.length) text += `, ${missing.length} holes missing`;
      else text += ` thru ${played}`;
    }
    return { text, final, winner, leader: up > 0 ? 'a' : up < 0 ? 'b' : null, up: Math.abs(up), played, missing, endIndex };
  }
  function nextHole(holes, length) {
    if (matchStatus(holes, length).final) return null;
    for (let i = 0; i < length; i++) if (!['a', 'b', 'h'].includes(holes[i])) return i;
    return null;
  }
  function teamPoints(list) {
    const p = { a: 0, b: 0 };
    for (const s of list) if (s.final) { if (s.winner === 'h') { p.a += .5; p.b += .5; } else p[s.winner]++; }
    return p;
  }
  function overall(list) {
    const p = teamPoints(list), half = list.length / 2, done = list.every(s => s.final);
    return { ...p, target: half + .5, outcome: p.a > half ? 'a' : p.b > half ? 'b' : done ? 'tie' : null };
  }
  // How many matches a list of team letters needs: the bigger team sets it, up to 8 a side. Nobody picked yet: 8.
  function shape(teams) {
    const n = Math.min(8, Math.max(...['a', 'b'].map(t => teams.filter(x => x === t).length))) || 8;
    return { pairs: Math.ceil(n / 2), singles: n };
  }
  const fmtPoints = n => { const w = Math.floor(n); return n % 1 ? (w || '') + '½' : String(w); };

  // Handicaps: "+2" is better than scratch, so it is stored as -2. '' = blank (null); undefined = not valid.
  function parseHcp(s) {
    s = String(s).trim(); if (!s) return null;
    if (!/^\+?\d{1,2}(\.\d)?$/.test(s)) return undefined;
    const n = Number(s.replace('+', '')); if (n > 54) return undefined;
    return s[0] === '+' && n ? -n : n;
  }
  const fmtHcp = n => n == null ? '–' : n < 0 ? '+' + -n : String(n);
  function parsePlayers(text) {
    // Accepts "Dave 12" and group-chat lines such as "@~Dave Smith (12 hdc)" or "Dave - 12 handicap".
    return text.split('\n').map(l => l.replace(/[\u200b-\u200f\u2060-\u2069\ufeff]/g, '').replace(/^[\s@~]+/, '').trim()).filter(Boolean).map(l => {
      const t = l.replace(/[()]/g, ' ').replace(/\b(handicap|hdcp|hcp|hdc|hc)\b\.?/gi, ' ').trim();
      const m = t.match(/^(.*?)[\s,:\u2013\u2014-]+(\+?\d{1,2}(?:\.\d)?)$/), hcp = m ? parseHcp(m[2]) : undefined;
      return m && m[1].trim() && hcp !== undefined ? { name: m[1].trim(), hcp } : { name: l, hcp: null };
    });
  }
  function balance(players) {
    const side = t => { const all = players.filter(p => p.team === t), k = all.filter(p => p.hcp != null);
      const total = Math.round(k.reduce((s, p) => s + p.hcp, 0) * 10) / 10;
      return { n: all.length, known: k.length, total, avg: k.length ? Math.round(total / k.length * 10) / 10 : null }; };
    const a = side('a'), b = side('b'), ok = a.avg != null && b.avg != null;
    const gap = ok ? Math.round(Math.abs(a.avg - b.avg) * 10) / 10 : null;
    return { a, b, stronger: gap ? (a.avg < b.avg ? 'a' : 'b') : null, gap };
  }
  globalThis.Scoring = { matchStatus, nextHole, teamPoints, overall, shape, fmtPoints, parseHcp, fmtHcp, parsePlayers, balance };
})();
