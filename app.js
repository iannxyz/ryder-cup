(() => {
  const S = Scoring, $ = s => document.querySelector(s);
  // Build elements. Text always goes in as text, never as HTML, because names come from other people.
  const h = (tag, p, ...kids) => { const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
    for (const [k, v] of Object.entries(p || {})) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className += ' ' + v;
      else if (k in e && k !== 'list') e[k] = v; else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v); }
    e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e; };

  // ---- the fixed shape of the weekend
  const DAYS = [
    { d: 1, title: 'Saturday, Oak Glen', groups: [['f', 'Scramble, front 9'], ['b', 'Alternate shot, back 9']] },
    { d: 2, title: 'Sunday, Willow Glen', groups: [['s', 'Singles, 18 holes']] }];
  const T1 = ['10:20', '10:30', '10:40', '10:50'], T2 = ['9:15', '9:25', '9:35', '9:45'];
  const ALL_MATCHES = [], ALL_SLOTS = [];      // room for 8 a side; fit() picks the ones in play
  for (const k of 'fb') for (let i = 1; i <= 4; i++) ALL_MATCHES.push({ id: k + i, kind: k, len: 9, first: k === 'f' ? 1 : 10, slot: `pairs/g${i}`, per: 2, when: k === 'f' ? T1[i - 1] : 'after the front 9', name: k === 'f' ? 'Scramble' : 'Alternate shot' });
  for (let i = 1; i <= 8; i++) ALL_MATCHES.push({ id: 's' + i, kind: 's', len: 18, first: 1, slot: `singles/s${i}`, per: 1, when: T2[(i - 1) >> 1], name: 'Singles' });
  for (let i = 1; i <= 4; i++) ALL_SLOTS.push({ path: `pairs/g${i}`, label: `Group ${i}, ${T1[i - 1]} AM`, keys: ['a1', 'b1', 'a2', 'b2'] });
  for (let i = 1; i <= 8; i++) ALL_SLOTS.push({ path: `singles/s${i}`, label: `Singles ${i}, ${T2[(i - 1) >> 1]} AM`, keys: ['a1', 'b1'] });

  // The bigger team decides how many matches there are: 6 a side is 3 + 3 + 6 = 12. A match that has scores is never hidden.
  let MATCHES = ALL_MATCHES, SLOTS = ALL_SLOTS;
  function fit() {
    const n = S.shape(Object.values(cfg.players || {}).map(p => p.team)), scored = m => holes(m).some(Boolean);
    MATCHES = ALL_MATCHES.filter(m => +m.id.slice(1) <= (m.kind === 's' ? n.singles : n.pairs) || scored(m));
    SLOTS = ALL_SLOTS.filter(s => MATCHES.some(m => m.slot === s.path));
  }

  // ---- which event: the private key sits after the # so it is never sent to the web host
  const parse = () => { const [key, view = 'me', id] = location.hash.slice(1).split('/'); return { key, view, id }; };
  let R = parse(), store = null, cfg = {}, sel = null, lock = 0, last = null, drag = null;
  const mem = { get: k => { try { return localStorage.getItem('rc:' + R.key + ':' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('rc:' + R.key + ':' + k, v); } catch {} } };
  let myTeam = null, meId = null, tut = null, tried = '';      // meId: this phone's player, '-' for someone just watching
  const link = (...p) => '#' + [R.key, ...p].join('/'), go = (...p) => { location.hash = link(...p); };

  const team = t => cfg.teams?.[t]?.name || (t === 'a' ? 'Team 1' : 'Team 2');
  const players = () => Object.entries(cfg.players || {}).map(([id, p]) => ({ id, name: p.name || '?', team: p.team || '', hcp: p.hcp ?? null, o: p.o || 0 })).sort((x, y) => x.o - y.o);
  const slotVal = (path, k) => { const [g, n] = path.split('/'); return cfg[g]?.[n]?.[k] || ''; };
  const side = (m, t) => { const n = []; for (let i = 1; i <= m.per; i++) { const p = cfg.players?.[slotVal(m.slot, t + i)]; if (p) n.push(p.name); } return n; };
  const sideText = (m, t) => { const n = side(m, t); return n.length ? n.join(' & ') + (n.length < m.per ? ' & ?' : '') : 'Not set yet'; };
  const holes = m => Array.from({ length: m.len }, (_, i) => store.hole(m.id, i + m.first));
  const status = m => S.matchStatus(holes(m), m.len, m.first);
  const word = (r, m) => r === 'h' ? 'Halved' : r === 'a' || r === 'b' ? `${team(r)} won` : 'Cleared';

  // ---- who is holding this phone
  const me = () => meId && cfg.players?.[meId] ? { id: meId, name: cfg.players[meId].name || '?', team: cfg.players[meId].team || '' } : null;
  const inMatch = (m, pid) => ['a1', 'a2', 'b1', 'b2'].some(k => slotVal(m.slot, k) === pid);
  const mine = p => today().flatMap(d => d.groups.map(g => g[0])).flatMap(k => MATCHES.filter(m => m.kind === k && inMatch(m, p.id)));
  const current = p => mine(p).find(m => !status(m).final) || null;
  const others = (m, t, pid) => side(m, t).filter(n => n !== cfg.players[pid]?.name);
  const dayOf = m => DAYS.find(d => d.groups.some(g => g[0] === m.kind)).title;
  const timeOf = m => m.kind === 'b' ? 'Right after the front 9' : m.when + ' AM';
  const isSet = m => side(m, 'a').length + side(m, 'b').length > 0;
  // A format nobody has been put into yet gets one line, not a column of blanks.
  const rows = (ms, to) => ms.some(m => isSet(m) || status(m).played) ? ms.map(m => row(m, to)) : h('div.card', {}, `${ms[0]?.name || 'These'} matchups haven’t been set yet.`);

  // Counts down to Saturday's first tee time, in California time whatever the phone is set to. Gone once play starts.
  const FIRST_TEE = Date.parse('2027-01-02T10:20:00-08:00');
  function countdown(slim) {
    const min = Math.ceil((FIRST_TEE - Date.now()) / 60000); if (min <= 0) return null;
    const part = (n, w) => h('span', {}, h('b', {}, n), ` ${w}${n === 1 ? '' : 's'}`);
    if (slim) return h('p.count.slim', { role: 'timer' }, 'First tee in ', h('b', {}, `${Math.floor(min / 60)}h ${min % 60}m`));
    return h('div.count', { role: 'timer' }, h('div.nums', {}, part(Math.floor(min / 60), 'hour'), part(min % 60, 'minute')), h('small', {}, 'to first tee: Sat, January 2, 10:20 AM'));
  }

  // ---- artwork (fixed drawings, no names in here)
  const svg = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };
  const COURSE = `<svg class="course" viewBox="0 0 800 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b2419"/><stop offset=".5" stop-color="#2c5a3c"/><stop offset=".8" stop-color="#d9a94e"/><stop offset="1" stop-color="#f3d793"/></linearGradient>
    <linearGradient id="grn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6fa04c"/><stop offset="1" stop-color="#2f6a37"/></linearGradient></defs>
    <path fill="url(#sky)" d="M0 0h800v260H0z"/><circle cx="250" cy="176" r="30" fill="#fff1c4"/>
    <path fill="#5d7f4d" d="M0 178c90-34 170-22 260-6s190-34 300-22 170 22 240 6v104H0z"/>
    <g fill="#16402b"><path d="M0 196c60-10 120-4 180 4s130 34 210 62H0z"/><path d="M20 200l16-52 16 52zM48 202l13-42 13 42zM78 204l17-60 17 60zM116 204l12-36 12 36zM690 196l17-62 17 62zM722 198l14-46 14 46zM752 198l18-66 18 66zM660 198l12-36 12 36z"/></g>
    <path fill="#245a35" d="M0 214c140-20 250 0 390-6s270-22 410-8v60H0z"/>
    <path fill="url(#grn)" d="M250 260c20-34 130-48 260-46s230 16 290 34v12z"/>
    <path fill="#ecd9a4" d="M330 236c18-10 62-10 74 0s-14 16-38 16-50-8-36-16z"/><path fill="#c9b077" d="M330 236c18-10 62-10 74 0-20-4-54-5-74 0z"/>
    <g transform="translate(42 2)"><ellipse cx="560" cy="229" rx="13" ry="3.5" fill="#123322"/><path stroke="#fff" stroke-width="3.5" d="M560 229V108"/>
    <path fill="#b3202a" d="M562 108c18-8 30 6 50 0v17c-20 6-32-8-50 0z"/><path fill="#1b4690" d="M562 125c18-8 30 6 50 0v17c-20 6-32-8-50 0z"/><circle cx="532" cy="233" r="4.5" fill="#fff"/></g></svg>`;
  const ICONS = { me: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4.2 3.8-6 7.5-6s6.7 1.8 7.5 6"/>', board: '<path d="M7.500 4h9v5.500a4.500 4.500 0 0 1-9 0zM7.500 6H4c0 3.500 1.500 5 4 5M16.500 6H20c0 3.500-1.500 5-4 5M12 14v4M8 20.500h8"/>',
    matches: '<path d="M4 7h7M4 12h7M4 17h7M15 7h5M15 12h5M15 17h5"/>', course: '<path d="M8 21V3.500l9 3.700L8 11"/><path d="M4 21h15"/>', score: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500"/>', setup: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.500" cy="7" r="2.300"/><circle cx="8.500" cy="17" r="2.300"/>' };
  const icon = k => svg(`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>`);
  const CUP = `<svg class="cup" viewBox="0 0 100 150" aria-hidden="true"><defs><linearGradient id="au" x1="0" x2="1"><stop offset="0" stop-color="#9a6d1c"/><stop offset=".3" stop-color="#fbe9a8"/><stop offset=".55" stop-color="#d9a93c"/><stop offset="1" stop-color="#8a5f17"/></linearGradient></defs>
    <g fill="none" stroke="url(#au)" stroke-width="5"><path d="M26 48C4 44 4 82 33 80"/><path d="M74 48c22-4 22 34-7 32"/></g>
    <g fill="url(#au)"><circle cx="50" cy="9" r="5"/><path d="M47 12h6l2 10H45zM30 36c0-10 10-15 20-15s20 5 20 15zM24 38h52v6H24zM27 46h46c0 30-8 44-19 48v12h-8V94C35 90 27 76 27 46zM40 106h20l4 9H36z"/></g>
    <path fill="#3a2413" d="M30 115h40l4 27H26z"/><path fill="url(#au)" d="M37 122h26v12H37zM22 142h56v6H22z"/></svg>`;

  // ---- views
  function board() {
    const p = me(), cur = p && current(p);
    const all = MATCHES.map(m => ({ m, s: status(m) })), o = S.overall(all.map(x => x.s)), playing = all.filter(x => x.s.played && !x.s.final).length, done = all.filter(x => x.s.final).length;
    const head = o.outcome === 'tie' ? `All tied, ${S.fmtPoints(o.a)} to ${S.fmtPoints(o.b)}` : o.outcome ? `${team(o.outcome)} wins the cup` : cfg.name || `${team('a')} v ${team('b')}`;
    const sub = o.outcome && cfg.name ? cfg.name : 'January 2 and 3, 2027';
    const pts = t => h('div.panel', { class: t }, h('h2', {}, team(t)), h('div.pts', {}, S.fmtPoints(o[t])));
    const fill = (v, i) => Math.max(0, Math.min(1, v - i)) * 100;
    const track = h('div.track', { 'aria-hidden': 'true' }, Array.from({ length: all.length }, (_, i) => h('i', {}, h('b.fa', { style: `width:${fill(o.a, i)}%` }), h('b.fb', { style: `width:${fill(o.b, all.length - 1 - i)}%` }))));
    const kinds = [['f', 'Scramble'], ['b', 'Alternate shot'], ['s', 'Singles']];
    const live = all.filter(x => x.s.played && !x.s.final).map(x => x.m), order = today()[0].d === 2 ? 'sfb' : 'fbs';
    const next = all.filter(x => !x.s.played).map(x => x.m).sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind)), up = next.filter(m => m.kind === next[0].kind).slice(0, 4);
    return [h('header.hero', {}, svg(COURSE), h('div.title', {}, h('h1', {}, head), h('p', {}, sub))),
      h('div.score', {}, pts('a'), svg(CUP), pts('b')), track,
      h('p.target', {}, h('b', {}, `${S.fmtPoints(o.target)} points wins the cup`), h('span', {}, `${done} of ${all.length} matches finished`)), countdown(true),
      live.length > 0 && [h('h2', {}, 'On the course now'), live.map(m => row(m, 'match'))],
      !live.length && up.length > 0 && [h('h2', {}, `Up next: ${up[0].name.toLowerCase()}`), rows(up, 'match')],
      h('a.btn.gold.wide', { href: p ? (cur ? link('score', cur.id) : link('me')) : link('score') }, p ? (cur ? 'Score my match' : 'My matches') : 'Enter scores'),
      h('h2', {}, 'Points by format'),
      h('div.card.plates', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th.a', {}, team('a')), h('th.b', {}, team('b')), h('th', {}, 'To play'))),
        h('tbody', {}, kinds.map(([k, n]) => { const g = all.filter(x => x.m.kind === k).map(x => x.s), p = S.teamPoints(g);
          return h('tr', {}, h('th', { scope: 'row' }, n), h('td', {}, S.fmtPoints(p.a)), h('td', {}, S.fmtPoints(p.b)), h('td', {}, g.filter(s => !s.final).length)); }))))];
  }
  function whoView() {
    const ps = players().sort((x, y) => x.name.localeCompare(y.name)), btn = p => h('button', { id: 'me-' + p.id, class: p.team ? 't' + p.team : '', onclick: () => pick(p.id) }, p.name);
    const pick = id => { meId = id; mem.set('me', id); myTeam = cfg.players?.[id]?.team || null; tut = mem.get('tut') || id === '-' ? null : 0; tried = '';
      if (R.view === 'me' || R.view === 'board') go(id === '-' ? 'board' : 'me'); scrollTo(0, 0); draw(true); };
    const col = t => h('div', {}, h('h3', {}, team(t)), ps.filter(p => p.team === t).map(btn)), none = ps.filter(p => !p.team);
    return [h('header.hero', {}, svg(COURSE), h('div.title', {}, h('p.name', {}, cfg.name || 'Golf weekend'), h('p', {}, 'January 2 and 3, 2027'))), countdown(), h('h1', {}, 'Who are you?'), h('p.lead', {}, 'Tap your name to see your matches and keep score.'), h('div.who', {}, col('a'), col('b')),
      none.length > 0 && [h('h3', { style: 'margin-top:14px' }, 'No team yet'), h('div.who', {}, none.map(btn))],
      h('button.quiet.wide', { id: 'watch', onclick: () => pick('-') }, 'I’m just watching')];
  }
  // The two sides facing each other, with the state of the match underneath. Red is always on the left.
  const clock = m => m.kind === 'b' ? 'After the front 9' : `${COURSE_DAY[courseOf(m)]}, ${m.when} AM`;
  function face(m, text, lead, pid) {
    const half = t => { const n = side(m, t), p = pid && cfg.players[pid]; return h('div', { class: t }, h('small', {}, team(t)), n.length ? n.map(x => h('b', {}, p && p.team === t && x === p.name ? 'You' : x)) : h('b.none', {}, 'Not set yet')); };
    return h('div.face', {}, h('div.top', {}, h('b', {}, m.name), h('span', {}, clock(m))), h('div.halves', {}, half('a'), h('i', { 'aria-hidden': 'true' }, 'v'), half('b')), h('div.state', { class: lead || '', 'aria-live': 'polite' }, text));
  }
  const stats = (ck, n) => { const c = COURSES[ck]; return h('dl.stats', {}, [['Par', c.par[n - 1]], ['Yards', c.yds[n - 1]], ['Handicap', c.hcp[n - 1]]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))); };
  const HOW = { f: 'Both partners hit every shot, and you play from the better ball.', b: 'One ball per pair. Partners take turns hitting it.', s: 'You against one opponent, 18 holes.' };
  const fromMe = (s, t) => !s.played ? 'Not started' : s.winner === 'h' ? 'Halved' : s.final ? `${s.winner === t ? 'You won' : 'You lost'} ${s.text}`
    : !s.leader ? s.text : s.leader === t ? `You’re ${s.text}` : `You’re ${s.text.replace('UP', 'DOWN')}`;
  function meView() {
    const p = me(); if (!p) return whoView();
    const t = p.team, foe = t === 'a' ? 'b' : 'a', ms = t ? mine(p) : [], cur = t && current(p), has = k => ms.some(m => m.kind === k);
    const vs = m => others(m, foe, p.id).join(' & ') || 'opponent not set yet';
    const s = cur && status(cur), nx = cur && S.nextHole(holes(cur), cur.len);
    const plan = ([k, n]) => { const g = ms.filter(m => m.kind === k), day = k === 's' ? 'Sunday' : 'Saturday';
      return g.length ? g.map(m => { const x = status(m); return h('a.stop', { href: link('score', m.id), id: 'g-' + m.id }, h('span', {}, h('b', {}, m.name), h('small', {}, `v ${vs(m)}`)),
          h('span.when', { class: x.winner && x.winner !== 'h' ? x.winner : x.leader || '' }, x.played ? h('b', {}, fromMe(x, t).replace('You’re ', '').replace(/ thru.*/, '')) : '', h('small', {}, x.final ? 'Final' : x.played ? `thru ${x.played}` : clock(m)))); })
        : h('div.stop', {}, h('span', {}, h('b', {}, n.split(',')[0]), h('small', {}, 'Your opponent hasn’t been set yet')), h('span.when', {}, h('small', {}, day))); };
    return [countdown(true), h('div.hi', {}, h('h1', {}, `Hi, ${p.name}`), t && h('b.tag', { class: t }, team(t))), !t && h('p.lead', {}, 'You’re not on a team yet. Check back soon.'),
      cur && [face(cur, s.played ? fromMe(s, t) : `Your next match`, s.leader, p.id), h('p.how', {}, HOW[cur.kind]),
        h('a.btn.gold.wide', { id: 'play', href: link('score', cur.id) }, s.played ? `Score hole ${nx + cur.first}` : 'Start scoring')],
      t && !cur && ms.length > 0 && has('s') && h('div.card', {}, h('b', {}, 'All your matches are finished.')),
      t && [h('h2', {}, 'Your weekend'), h('div.card.plan', {}, today().flatMap(d => d.groups).map(plan))],
      h('div.row', { style: 'margin-top:14px' }, h('button.quiet', { id: 'how', onclick: () => { tut = 0; tried = ''; scrollTo(0, 0); draw(true); } }, 'How to keep score'),
        h('button.quiet', { id: 'notme', onclick: () => { meId = null; mem.set('me', ''); scrollTo(0, 0); draw(true); } }, `Not ${p.name}?`))];
  }
  function tutorial() {
    const p = me(), t = p.team || 'a', foe = t === 'a' ? 'b' : 'a', cur = p.team && current(p), end = () => { tut = null; mem.set('tut', '1'); scrollTo(0, 0); draw(true); };
    const tap = x => { tried = x; draw(true); }, say = tried === 'h' ? 'Halved: nobody goes up.' : tried === t ? 'You’re 1 UP thru 1.' : 'You’re 1 DOWN thru 1.';
    const steps = [
      ['Find your match', [h('p', {}, 'My match shows who you’re playing, when you tee off and how you stand.'),
        cur && isSet(cur) && h('p', {}, h('b', {}, `First up: ${cur.name.toLowerCase()} v ${others(cur, foe, p.id).join(' & ') || 'an opponent to be set'}, ${dayOf(cur).split(',')[0]}, ${timeOf(cur).replace('Right', 'right')}.`))]],
      ['After each hole, tap who won it', [h('p', {}, 'No strokes to add up. Try it, this one doesn’t count:'), h('p.hole.cond', {}, 'Hole 1: who won it?'),
        h('div.pick', {}, ['a', 'h', 'b'].map(x => h('button', { id: 'try-' + x, class: (x === 'h' ? 'half' : 't' + x) + (tried === x ? ' on' : ''), onclick: () => tap(x) }, x === 'h' ? 'Halved' : team(x)))),
        h('p', { role: 'status', style: 'text-align:center;font-weight:700;min-height:1.5em' }, tried ? say : '')]],
      ['It saves by itself', [h('p', {}, 'One person per match can keep score. Everyone’s phone updates.'), h('p', {}, 'Wrong tap? Tap that hole’s number to fix it.'), h('p', {}, 'No signal? Keep going. Scores wait on your phone and send when you’re back.')]]];
    const [title, body] = steps[tut], lastStep = tut === steps.length - 1;
    return [h('p.lead', { style: 'margin:0 0 6px' }, `How it works, ${tut + 1} of ${steps.length}`), h('h1', {}, title), h('div.card', {}, body),
      h('button.gold.wide', { id: 'tnext', onclick: () => { if (lastStep) end(); else { tut++; scrollTo(0, 0); draw(true); } } }, lastStep ? 'Got it' : 'Next'),
      !lastStep && h('button.quiet.wide', { id: 'tskip', onclick: end }, 'Skip')];
  }
  function row(m, to) {
    const s = status(m), [l1, l2] = s.final || !s.played ? [s.played ? s.text : 'vs', ''] : s.text.split(/ (?=thru)|, /);
    const nm = t => h('span.nm', { class: t + (s.leader === t ? ' up' : '') }, sideText(m, t));
    return h('a.match', { href: link(to, m.id), id: 'm-' + m.id, class: s.final ? 'final' : '' }, nm('a'),
      h('span.st', { class: s.leader || (s.played ? 'sq' : '') }, h('b', {}, l1), l2 && h('small', {}, l2), s.final && h('small', {}, 'Final'), !s.played && m.kind !== 'b' && h('small', {}, m.when)), nm('b'));
  }
  const today = () => { const d = new Date(); return d.getFullYear() === 2027 && d.getMonth() === 0 && d.getDate() >= 3 ? [DAYS[1], DAYS[0]] : DAYS; };
  const lists = to => today().map(day => day.groups.map(([k, n]) => [h('h2', {}, `${day.title.split(',')[0]}: ${n}`), rows(MATCHES.filter(m => m.kind === k), to)]));
  const sides = () => h('div.sides', { 'aria-hidden': 'true' }, h('span.a', {}, team('a')), h('span.b', {}, team('b')));
  const matches = () => [h('h1', {}, 'Matches'), sides(), lists('match')];

  function pickTeam() {
    if (!myTeam) return [h('h1', {}, 'Which team are you on?'), h('button.quiet.wide', { id: 'iam', onclick: () => { meId = null; mem.set('me', ''); draw(true); } }, 'I’m playing: pick my name'), h('div.pick', {}, ['a', 'b'].map(t => h('button.t' + t, { id: 'team-' + t, onclick: () => { myTeam = t; mem.set('team', t); draw(); } }, team(t))))];
    return [h('h1', {}, 'Pick your match'), h('p.lead', {}, `You’re on ${team(myTeam)}. `, h('button.quiet', { id: 'iam', style: 'min-height:44px;font-size:16px;padding:4px 12px;margin-left:6px', onclick: () => { meId = null; mem.set('me', ''); draw(true); } }, 'I’m playing'), h('button.quiet', { id: 'chg', style: 'min-height:44px;font-size:16px;padding:4px 12px;margin-left:6px', onclick: () => { myTeam = null; draw(); } }, 'Change')), sides(), lists('score')];
  }
  function strip(m, s, cur, tap) {
    return h('div.strip', {}, holes(m).map((r, i) => { const n = i + m.first, over = s.endIndex != null && i > s.endIndex;
      return h('button', { id: 'h' + n, class: [r && !over ? 'r' + r : '', cur === n ? 'cur' : '', store.isPending(m.id, n) ? 'wait' : ''].join(' '), disabled: !tap || over, onclick: () => tap(n),
        'aria-label': `Hole ${n}: ${over ? 'not needed' : r ? word(r, m) : 'no score'}` }, h('small', {}, n), over ? '–' : r === 'h' ? '½' : r === 'a' || r === 'b' ? (r === 'a' ? '◀' : '▶') : '·'); }));
  }
  const header = (m, s, pid) => face(m, s.final && s.winner !== 'h' ? `${team(s.winner)} won ${s.text}` : s.leader ? `${team(s.leader)} ${s.text}` : s.text, s.leader, pid);
  function matchView(id) {
    const m = MATCHES.find(x => x.id === id); if (!m) return matches(); const s = status(m);
    return [h('a.btn.quiet', { href: link('matches'), style: 'background:none;padding-left:0' }, '‹ All matches'), header(m, s), h('div.card', {}, strip(m, s), h('p.soft', { style: 'margin:4px 0 0' }, `◀ ${team('a')} won the hole, ▶ ${team('b')} won it, ½ halved`)),
      h('a.btn.gold', { href: link('score', m.id), style: 'width:100%' }, s.played ? 'Enter or fix scores' : 'Enter scores')];
  }
  function scoreView(id) {
    const m = MATCHES.find(x => x.id === id); if (!m) return pickTeam();
    const s = status(m), nx = S.nextHole(holes(m), m.len); if (sel && sel.id !== id) sel = null;
    const cur = sel ? sel.n : nx == null ? null : nx + m.first, val = cur && store.hole(m.id, cur);
    const save = r => { if (Date.now() < lock) return; lock = Date.now() + 600; store.score(m.id, cur, r); last = { id, n: cur, r }; sel = null; draw(); };
    const p = me(), own = p && inMatch(m, p.id), then = own && s.final && current(p);
    const names = t => { const n = own && p.team === t ? ['You', ...others(m, t, p.id)].join(' & ') : side(m, t).join(' & '); return n && h('small', {}, n); };
    return [h('a.btn', { href: link(own ? 'me' : p ? 'matches' : 'score'), style: 'background:none;padding-left:0' }, own ? '‹ My matches' : p ? '‹ All matches' : '‹ Pick another match'), header(m, s, own && p.id),
      h('div.card', {}, cur ? [h('div.holebar', {}, h('h2', {}, `Hole ${cur}`), stats(courseOf(m), cur), h('a', { id: 'hmap', href: link('course', `${courseOf(m)}-${cur}`), 'aria-label': `Map of hole ${cur}` }, icon('course'), 'Map')), geoBox(courseOf(m), cur), h('p.hole.cond', {}, 'Who won the hole?'),
        h('div.pick', {}, h('button.ta', { id: 'pa', class: val === 'a' ? 'on' : '', 'aria-pressed': val === 'a', onclick: () => save('a') }, team('a'), names('a')),
          h('button.half', { id: 'ph', class: val === 'h' ? 'on' : '', 'aria-pressed': val === 'h', onclick: () => save('h') }, 'Halved'),
          h('button.tb', { id: 'pb', class: val === 'b' ? 'on' : '', 'aria-pressed': val === 'b', onclick: () => save('b') }, team('b'), names('b'))),
        sel && h('div.row', {}, val && h('button.quiet', { id: 'clr', onclick: () => save('x') }, `Clear hole ${cur}`), h('button.quiet', { id: 'back', onclick: () => { sel = null; draw(); } }, nx == null ? 'Leave it as is' : 'Back to next hole'))]
        : [h('p.hole.cond', {}, 'Match finished'), then && h('a.btn.gold.wide', { id: 'then', href: link('score', then.id) }, `Next: ${then.name.toLowerCase()}`)],
        last?.id === id && !sel && h('p', { style: 'text-align:center;margin:8px 0 0' }, `Hole ${last.n}: ${word(last.r, m)}${store.isPending(m.id, last.n) ? ' (saved on this phone, sending…)' : ', saved'}`),
        h('p.soft', { style: 'margin:14px 0 0' }, 'Made a mistake? Tap the hole to fix it.'), strip(m, s, cur, n => { sel = { id, n }; draw(); }))];
  }

  // ---- the courses: white-tee card, and maps drawn from OpenStreetMap shapes
  const COURSE_DAY = { oak: 'Saturday', willow: 'Sunday' }, courseOf = m => m.kind === 's' ? 'willow' : 'oak';
  const FILL = { f: '#6fae4e', g: '#b9e58a', b: '#f0dca6', t: '#9ccc78', w: '#4f9fd0' };
  let backTo = null;
  const shapes = own => SHAPES.map(([t, hole, d]) => `<path fill="${FILL[t]}" fill-rule="evenodd"${t === 'w' || hole.split(' ').some(own) ? '' : ' opacity=".28"'} d="${d}"/>`).join('');
  function holeMap(ck, n) {
    const c = COURSES[ck], L = c.lines[n - 1], a = L[0], z = L.at(-1), turn = -Math.PI / 2 - Math.atan2(z[1] - a[1], z[0] - a[0]), cos = Math.cos(turn), sin = Math.sin(turn);
    const P = L.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]), xs = P.map(q => q[0]), ys = P.map(q => q[1]);
    // The spot a given number of yards short of the green, along the line of play.
    const at = d => { for (let i = P.length - 1; i > 0; i--) { const [p, q] = [P[i], P[i - 1]], s = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d <= s || i === 1) { const f = Math.min(1, d / s); return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; } d -= s; } };
    const top = Math.min(...ys) - 38, H = Math.max(...ys) - top + 26, W = Math.max(Math.max(...xs) - Math.min(...xs) + 110, H * .62), left = (Math.max(...xs) + Math.min(...xs) - W) / 2, u = H / 100, tee = at(c.yds[n - 1]);
    const mark = d => { const [x, y] = at(d); return `<circle cx="${x}" cy="${y}" r="${u}" fill="#fff"/><text x="${x + u * 2.2}" y="${y + u * 1.3}" font-size="${u * 3.8}">${d}</text>`; };
    return svg(`<svg class="map" viewBox="${left} ${top} ${W} ${H}" role="img" aria-label="Map of hole ${n}, tee at the bottom, green at the top"><g transform="rotate(${turn * 180 / Math.PI})">${shapes(k => k === `${ck}-${n}`)}</g>
      <polyline points="${P.map(q => q.join()).join(' ')}" fill="none" stroke="#fff" stroke-width="${u * .45}" stroke-dasharray="${u * 1.6} ${u * 1.4}"/>${[100, 150, 200].filter(d => d < c.yds[n - 1] - 60).map(mark).join('')}
      <circle cx="${tee[0]}" cy="${tee[1]}" r="${u * 1.5}" fill="#fff" stroke="#14271d" stroke-width="${u * .5}"/><text x="${tee[0] + u * 2.8}" y="${tee[1] + u * 1.3}" font-size="${u * 3.8}">White</text>
      <path d="M${P.at(-1)[0]} ${P.at(-1)[1]}v${-u * 6}l${u * 3.4} ${u * 1.4}l${-u * 3.4} ${u * 1.4}" fill="#b3202a" stroke="#14271d" stroke-width="${u * .4}"/>
      <circle id="you" data-turn="${turn}" r="${u * 1.7}" fill="#ffcf33" stroke="#14271d" stroke-width="${u * .6}" style="display:none"/></svg>`);
  }
  // ---- live distance to the green. The position is used on this phone only: it is never saved or sent.
  const geo = { on: false, watch: null, pos: null, err: '' };
  const spot = c => [(c.longitude - ORIGIN[1]) * ORIGIN[2], (ORIGIN[0] - c.latitude) * ORIGIN[3]];
  function geoText(ck, n) {
    if (geo.err) return [geo.err]; const g = geo.pos; if (!g || Date.now() - g.at > 60000) return ['Finding you…'];
    const [x, y] = spot(g.coords), pin = COURSES[ck].pins[n - 1], d = Math.hypot(x - pin[0], y - pin[1]), acc = Math.round(g.coords.accuracy * 1.0936);
    if (acc > 60) return ['Weak GPS signal. Give it a moment.'];
    return d > 800 ? ['You’re not on this hole right now.'] : [h('b', {}, Math.round(d)), ' yards to the middle of the green', h('small', {}, `GPS is within about ${Math.max(acc, 3)} yards`)];
  }
  const geoBox = (ck, n) => h('div.geo', { id: 'geo', 'data-c': ck, 'data-n': n }, geo.on ? h('p', {}, geoText(ck, n)) : '',
    h('button', { id: 'geob', class: 'quiet', onclick: () => { geo.on = !geo.on; geo.err = ''; geo.pos = null; stopGeo(); draw(true); } }, geo.on ? 'Turn off distance' : 'Show my distance to the green'));
  function paintGeo() {
    const b = $('#geo'); if (!b) return; b.querySelector('p')?.replaceChildren(...geoText(b.dataset.c, +b.dataset.n));
    const you = $('#you'); if (!you) return; const ok = geo.on && geo.pos && !geo.err && Date.now() - geo.pos.at < 60000 && geo.pos.coords.accuracy < 55; you.style.display = ok ? '' : 'none';
    if (ok) { const [x, y] = spot(geo.pos.coords), t = +you.dataset.turn; you.setAttribute('cx', x * Math.cos(t) - y * Math.sin(t)); you.setAttribute('cy', x * Math.sin(t) + y * Math.cos(t)); }
  }
  function stopGeo() { if (geo.watch != null) navigator.geolocation.clearWatch(geo.watch); geo.watch = null; }
  // GPS runs only while a page that shows the distance is open and on screen, to spare the battery.
  function syncGeo() {
    const want = geo.on && $('#geo') && document.visibilityState === 'visible' && geo.err !== BLOCKED;
    if (!want) stopGeo();
    else if (!navigator.geolocation) geo.err = 'This browser can’t share your location.';
    else if (geo.watch == null) geo.watch = navigator.geolocation.watchPosition(p => { geo.pos = { coords: p.coords, at: Date.now() }; geo.err = ''; paintGeo(); },
      e => { if (e.code === 1) { geo.err = BLOCKED; stopGeo(); } else if (!geo.pos) geo.err = 'Can’t find you yet. Still trying…'; paintGeo(); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    paintGeo();
  }
  const BLOCKED = 'Location is blocked. Allow it for this site in your phone’s settings, then turn this off and on.';
  document.addEventListener('visibilitychange', () => syncGeo());
  function courseMap(ck) {
    const c = COURSES[ck], all = c.lines.flat(), x0 = Math.min(...all.map(p => p[0])) - 60, y0 = Math.min(...all.map(p => p[1])) - 60, W = Math.max(...all.map(p => p[0])) + 60 - x0, H = Math.max(...all.map(p => p[1])) + 60 - y0;
    const e = svg(`<svg class="map whole" viewBox="${x0} ${y0} ${W} ${H}" role="img" aria-label="Map of ${c.name}, north at the top. Tap a number for that hole.">${shapes(k => k.startsWith(ck))}
      ${c.lines.map((L, i) => { const p = [0, 1].map(k => L[0][k] + (L[1][k] - L[0][k]) * (L.length > 2 ? .45 : .3)), r = W / 44; return `<g data-n="${i + 1}"><circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="#fff" stroke="#14271d" stroke-width="${r / 8}"/><text class="num" x="${p[0]}" y="${p[1] + r * .42}" font-size="${r * 1.25}">${i + 1}</text></g>`; }).join('')}</svg>`);
    e.addEventListener('click', ev => { const g = ev.target.closest('[data-n]'); if (g) go('course', `${ck}-${g.dataset.n}`); }); return e;
  }
  const credit = () => h('p.lead.credit', {}, 'Maps are a guide: distances to the green are approximate. Shapes © ', h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap contributors'), '. Yardages from the club’s July 2026 card.');
  function courseView(id) {
    const [k, num] = (id || '').split('-'), ck = Object.hasOwn(COURSES, k) ? k : today()[0].d === 2 ? 'willow' : 'oak', c = COURSES[ck], n = +num;
    if (n >= 1 && n <= 18) return [h('a.btn', { href: backTo ? link('score', backTo) : link('course', ck), style: 'background:none;padding-left:0' }, backTo ? '‹ Back to scoring' : `‹ ${c.name}`),
      h('h1', { style: 'margin-bottom:6px' }, `${c.name}, hole ${n}`), stats(ck, n), geoBox(ck, n), holeMap(ck, n),
      h('div.row', { style: 'margin:10px 0' }, h('a.btn.gold', { id: 'hprev', href: link('course', `${ck}-${n === 1 ? 18 : n - 1}`) }, `‹ Hole ${n === 1 ? 18 : n - 1}`), h('a.btn.gold', { id: 'hnext', href: link('course', `${ck}-${n === 18 ? 1 : n + 1}`) }, `Hole ${n === 18 ? 1 : n + 1} ›`)), credit()];
    const sum = (a, f, t) => a.slice(f, t).reduce((x, y) => x + y, 0);
    const nine = (f, title) => h('div.card', {}, h('h3', {}, title), h('table.holes', {}, h('thead', {}, h('tr', {}, ['Hole', 'Par', 'White', 'Handicap', ''].map(x => h('th', {}, x)))),
      h('tbody', {}, c.par.slice(f, f + 9).map((p, i) => { const q = f + i + 1; return h('tr', { onclick: () => go('course', `${ck}-${q}`) }, h('th', { scope: 'row' }, q), h('td', {}, p), h('td', {}, c.yds[q - 1]), h('td', {}, c.hcp[q - 1]), h('td', {}, h('a', { href: link('course', `${ck}-${q}`), 'aria-label': `Map of hole ${q}` }, '›'))); }),
        h('tr.sum', {}, h('th', { scope: 'row' }, f ? 'In' : 'Out'), h('td', {}, sum(c.par, f, f + 9)), h('td', {}, sum(c.yds, f, f + 9)), h('td', {}, ''), h('td', {}, '')))));
    return [h('h1', {}, 'Courses'), h('div.row.courses', {}, Object.keys(COURSES).map(x => h('a.btn', { id: 'c-' + x, class: x === ck ? 'gold' : 'other', href: link('course', x), 'aria-current': x === ck ? 'true' : null }, `${COURSES[x].name}, ${COURSE_DAY[x]}`))),
      h('p.lead', { style: 'margin:12px 0' }, `White tees: par ${sum(c.par, 0, 18)}, ${sum(c.yds, 0, 18).toLocaleString('en-US')} yards, rating ${c.rating}, slope ${c.slope}. Tap a hole for its map.`),
      nine(0, ck === 'oak' ? 'Front 9, scramble' : 'Front 9'), nine(9, ck === 'oak' ? 'Back 9, alternate shot' : 'Back 9'), courseMap(ck), credit(),
      h('p.lead', { style: 'margin:0' }, h('a', { href: 'https://www.singinghillsgolfclub.com/golf/local-rules', target: '_blank', rel: 'noopener' }, 'Local rules on the club’s site'))];
  }

  // ---- setup
  const emptied = pid => { const c = {}; for (const s of ALL_SLOTS) for (const k of s.keys) if (slotVal(s.path, k) === pid) c[`${s.path}/${k}`] = ''; return c; };
  const move = (pid, t) => { if ((cfg.players[pid].team || '') !== t) store.setup({ [`players/${pid}/team`]: t, ...emptied(pid) }); };
  const wins = r => r.filter(Boolean).length;
  function chip(p) {
    return h('button.chip', { id: 'c-' + p.id, 'data-p': p.id, 'aria-label': `${p.name}, handicap ${S.fmtHcp(p.hcp)}. Drag to a team, or tap to edit.`, onclick: e => { if (e.detail === 0) edit(p.id); } },
      h('span.grip', { 'aria-hidden': 'true' }, '⠿'), h('span.nm', {}, p.name), h('b.cond', {}, S.fmtHcp(p.hcp)));
  }
  function edit(pid) {
    const p = players().find(x => x.id === pid); if (!p) return;
    const nm = h('input', { value: p.name, maxLength: 40, autocomplete: 'off' }), hc = h('input', { value: p.hcp == null ? '' : S.fmtHcp(p.hcp), placeholder: 'Leave blank if unknown', autocomplete: 'off' }), err = h('p.a', { role: 'alert' });
    const close = () => { d.close(); d.remove(); };
    const ok = t => { const v = S.parseHcp(hc.value), n = nm.value.trim(); if (!n) return void (err.textContent = 'Enter a name.');
      if (v === undefined) return void (err.textContent = 'Handicap should be a number up to 54, like 12, 8.5 or +2.');
      store.setup({ [`players/${pid}/name`]: n, [`players/${pid}/hcp`]: v }); if (t != null) move(pid, t); close(); };
    let sure = false;
    const d = h('dialog', { onclose: () => d.remove() }, h('h3', {}, 'Edit player'), h('label', {}, 'Name', nm), h('label', {}, 'Handicap', hc), err,
      h('div.row', {}, h('button.ta', { onclick: () => ok('a') }, team('a')), h('button.tb', { onclick: () => ok('b') }, team('b')), h('button.quiet', { onclick: () => ok('') }, 'No team yet')),
      h('div.row', {}, h('button', { onclick: () => ok() }, 'Save'), h('button.quiet', { onclick: close }, 'Cancel'),
        h('button.quiet.a', { onclick: e => { if (!sure) { sure = true; e.target.textContent = 'Tap again to remove'; } else { store.setup({ [`players/${pid}`]: null, ...emptied(pid) }); close(); } } }, 'Remove')));
    document.body.append(d); d.showModal();
  }
  function fairness(ps) {
    const b = S.balance(ps), un = ps.filter(p => p.team && p.hcp == null).length, weak = b.stronger === 'a' ? 'b' : 'a';
    const msg = b.gap == null ? 'Put players on both teams to compare them.' : !b.gap ? 'Dead even on average.' : `${team(b.stronger)} looks stronger on paper: its average handicap is ${b.gap} lower than ${team(weak)}’s.`;
    const col = t => h('div', { class: t }, h('span', {}, team(t)), h('b.cond', {}, b[t].avg == null ? '–' : S.fmtHcp(b[t].avg)), h('span.soft', {}, `average, ${b[t].n} player${b[t].n === 1 ? '' : 's'}`));
    return h('div.card', {}, h('div.fair', {}, col('a'), col('b')), h('p', { style: 'margin:10px 0 0;text-align:center' }, msg), b.a.n !== b.b.n && b.a.n > 0 && b.b.n > 0 && h('p', { style: 'margin:6px 0 0;text-align:center' }, `The teams are uneven: ${b.a.n} against ${b.b.n}.`),
      un > 0 && h('p.soft', { style: 'margin:6px 0 0;text-align:center' }, `${un} player${un > 1 ? 's have' : ' has'} no handicap and ${un > 1 ? 'are' : 'is'} left out of the average.`),
      h('p.soft', { style: 'margin:6px 0 0;text-align:center' }, 'Handicaps are only for comparing teams. They don’t change scores.'));
  }
  function fillSlots() {
    const c = {}, ps = players(), hc = p => p.hcp ?? 99;
    for (const kind of ['pairs', 'singles']) for (const t of 'ab') {
      const ss = SLOTS.filter(s => s.path.startsWith(kind)), used = new Set(ss.flatMap(s => s.keys.map(k => slotVal(s.path, k))));
      const free = ps.filter(p => p.team === t && !used.has(p.id)).sort((x, y) => hc(x) - hc(y));
      for (const s of ss) for (const k of s.keys) if (k[0] === t && !slotVal(s.path, k) && free.length) c[`${s.path}/${k}`] = free.shift().id;
    }
    if (Object.keys(c).length) store.setup(c);
  }
  function choose(path, k, pid) {
    const kind = path.split('/')[0], was = slotVal(path, k), c = {};
    if (pid) for (const s of ALL_SLOTS) if (s.path.startsWith(kind)) for (const q of s.keys) if (slotVal(s.path, q) === pid) c[`${s.path}/${q}`] = was;   // already placed: swap
    c[`${path}/${k}`] = pid; store.setup(c);
  }
  // ---- saved setups: who is on which team, and who plays who
  const snapshot = name => ({ name, at: Date.now(), teams: { a: team('a'), b: team('b') }, pairs: cfg.pairs || null, singles: cfg.singles || null,
    players: Object.fromEntries(players().map(p => [p.id, { name: p.name, team: p.team, hcp: p.hcp, o: p.o }])) });
  function clearTeams() {
    const c = { 'saved/auto': snapshot('Before the last clear'), pairs: null, singles: null };
    for (const p of players()) c[`players/${p.id}/team`] = '';
    store.setup(c);
  }
  // Names and handicaps stay as they are now, so a TBD that has since become a real person is not undone.
  function useSaved(id) {
    const v = cfg.saved?.[id]; if (!v) return;
    const c = { pairs: v.pairs || null, singles: v.singles || null, 'teams/a/name': v.teams.a, 'teams/b/name': v.teams.b };
    for (const p of players()) c[`players/${p.id}/team`] = v.players?.[p.id]?.team || '';
    for (const [pid, p] of Object.entries(v.players || {})) if (!cfg.players?.[pid]) c[`players/${pid}`] = p;
    store.setup(c);
  }
  function savedCard() {
    const list = Object.entries(cfg.saved || {}).sort((x, y) => y[1].at - x[1].at), any = players().some(p => p.team);
    const ask = (key, label, yes, run, cls = 'quiet') => sure === key
      ? h('div.row', {}, h('button.ta', { id: 'yes-' + key, onclick: () => { sure = ''; run(); } }, yes), h('button.quiet', { id: 'no-' + key, onclick: () => { sure = ''; } }, 'Cancel'))
      : h('button', { id: 'ask-' + key, class: cls, onclick: () => { sure = key; } }, label);
    const clear = h('div', { style: 'margin:0 0 12px' }, any && sure === 'clear' && h('p.lead', { style: 'margin:0 0 8px' }, 'This takes everyone off their team and empties the matchups. Players, handicaps and scores stay.'), any ? ask('clear', 'Clear teams', 'Yes, clear teams', clearTeams, 'quiet wide') : h('button.quiet.wide', { id: 'ask-clear', disabled: true }, 'Teams are clear'));
    return [clear, [h('h2', {}, 'Saved setups'), h('div.card', {}, h('p', { style: 'margin:0 0 8px' }, 'Save the teams and matchups as they are now, so you can come back to them.'),
        h('label', {}, 'Name', h('input', { id: 'svname', value: saveName, maxLength: 40, placeholder: `Setup ${list.filter(([k]) => k !== 'auto').length + 1}`, oninput: e => { saveName = e.target.value; } })),
        h('button', { id: 'svb', style: 'margin-top:8px', disabled: !any, onclick: () => { store.setup({ ['saved/s' + Store.id()]: snapshot(saveName.trim() || `Setup ${list.filter(([k]) => k !== 'auto').length + 1}`) }); saveName = ''; } }, 'Save this setup'),
        list.map(([id, v]) => h('div.saved', {}, h('div', {}, h('b', {}, v.name), h('div.soft', {}, `${new Date(v.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}, ${v.teams.a} ${Object.values(v.players || {}).filter(p => p.team === 'a').length} v ${v.teams.b} ${Object.values(v.players || {}).filter(p => p.team === 'b').length}`)),
          sure === 'use' + id && h('p', { style: 'margin:6px 0' }, 'This replaces the teams and matchups you have now. Names and handicaps stay as they are.'),
          h('div.row', { style: 'margin-top:6px' }, sure !== 'del' + id && ask('use' + id, 'Use this setup', 'Yes, use it', () => useSaved(id), ''), sure !== 'use' + id && ask('del' + id, 'Delete', 'Yes, delete it', () => store.setup({ ['saved/' + id]: null }))))))]];
  }
  let sure = '', saveName = '';
  let addText = '', addMsg = '', wipe = false, showLink = false;
  function setup() {
    const ps = players().sort((x, y) => (x.hcp ?? 99) - (y.hcp ?? 99) || x.o - y.o), pool = ps.filter(p => !p.team), started = Object.keys(store.remote?.scores || {}).some(m => ALL_MATCHES.some(x => x.id === m && wins(holes(x))));
    const zone = (t, title, list) => h('section.zone', { 'data-zone': t, class: t ? '' : 'pool' }, h('h3', { class: t }, title, h('span.soft', {}, ` ${list.length}`)), !t && list.length > 1 && h('p.soft', { style: 'margin:0 0 8px' }, 'Lowest handicap first, reading left to right.'), h('div.chips', {}, list.map(chip)), !list.length && h('p.soft', {}, t ? 'Drag names here' : 'Everyone is on a team.'));
    const slotSel = (s, k) => { const v = slotVal(s.path, k), t = k[0];
      return h('select', { id: `${s.path}/${k}`.replace(/\//g, '-'), 'aria-label': `${s.label}, ${team(t)}`, class: t, onchange: e => choose(s.path, k, e.target.value) }, h('option', { value: '' }, 'Pick a player'),
        ps.filter(p => p.team === t).map(p => h('option', { value: p.id, selected: p.id === v }, `${p.name} (${S.fmtHcp(p.hcp)})`))); };
    const nameIn = t => h('label', {}, `Team ${t === 'a' ? 1 : 2} name`, h('input', { id: 'tn-' + t, value: team(t), maxLength: 24, onchange: e => store.setup({ [`teams/${t}/name`]: e.target.value.trim() || (t === 'a' ? 'Team 1' : 'Team 2') }) }));
    const add = () => { const list = S.parsePlayers(addText); if (!list.length) return; let o = Math.max(0, ...ps.map(p => p.o)); const c = {};
      for (const p of list) { o++; c['players/p' + Store.id()] = { name: p.name.slice(0, 40), team: '', o, ...(p.hcp == null ? {} : { hcp: p.hcp }) }; }
      addText = ''; addMsg = `Added ${list.length}.`; store.setup(c); draw(true); };
    const missing = SLOTS.reduce((n, s) => n + s.keys.filter(k => !slotVal(s.path, k)).length, 0), ph = ps.filter(p => /^Player \d+$/.test(p.name));
    const [clearBox, savedBox] = savedCard(), url = location.origin + location.pathname + '#' + R.key;
    return [h('h1', {}, 'Setup'), started && h('div.card', {}, h('b', {}, 'Scoring has started. '), 'If you change who is in a match, the scores already entered stay with that match.'),
      h('div.card', {}, h('label', { style: 'margin-bottom:10px' }, 'Event name', h('input', { id: 'evname', value: cfg.name || '', maxLength: 30, onchange: e => store.setup({ name: e.target.value.trim() || null }) })), h('div.row', {}, nameIn('a'), nameIn('b'))),
      h('h2', {}, 'Teams'), h('p.lead', {}, 'Drag each name onto a team. Tap a name to edit it. Lowest handicaps are at the top.'),
      clearBox,
      h('div.zones', {}, (pool.length || !ps.length) && zone('', 'Not on a team', pool), zone('a', team('a'), ps.filter(p => p.team === 'a')), zone('b', team('b'), ps.filter(p => p.team === 'b')), !pool.length && ps.length > 0 && zone('', 'Not on a team', pool)), savedBox,
      h('h2', {}, 'How fair is it?'), fairness(ps),
      h('h2', {}, 'Add players'), h('div.card', {}, h('label', { htmlFor: 'add' }, 'One per line, with the handicap if you know it. You can paste from your group chat.'),
        h('textarea', { id: 'add', rows: 4, value: addText, placeholder: 'Dave Smith 12\nMike (18 hdc)', oninput: e => { addText = e.target.value; } }),
        h('div.row', { style: 'margin-top:8px' }, h('button', { id: 'addb', onclick: add }, 'Add players'), ph.length > 0 && h('button.quiet', { id: 'rmph', onclick: () => store.setup(Object.assign({}, ...ph.map(p => ({ [`players/${p.id}`]: null, ...emptied(p.id) })))) }, `Remove ${ph.length} placeholder${ph.length > 1 ? 's' : ''}`)), addMsg && h('p.soft', { role: 'status' }, addMsg)),
      h('h2', {}, 'Who plays who'), h('p.lead', {}, missing ? `${missing} spots still empty. ` : 'Every spot is filled. ', 'The same pairs play the scramble and the alternate shot.'),
      missing > 0 && h('button.gold', { id: 'fill', style: 'width:100%;margin-bottom:10px', onclick: fillSlots }, 'Fill empty spots, lowest handicaps together'),
      SLOTS.map((s, i) => [i === 0 && h('h3', {}, 'Saturday pairs'), s.path === 'singles/s1' && h('h3', { style: 'margin-top:18px' }, 'Sunday singles'), h('div.card', {}, h('b', {}, s.label), h('div.slots', {}, s.keys.map(k => slotSel(s, k))))]),
      h('h2', {}, 'Link for players'), h('div.card', {}, h('p', { style: 'margin:0 0 8px;overflow-wrap:anywhere' }, url),
        h('button', { id: 'copy', onclick: e => { const b = e.target; navigator.clipboard?.writeText(url).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Press and hold the link to copy'; }); } }, 'Copy link'),
        h('p.soft', { style: 'margin:8px 0 0' }, 'Anyone with this link can see and enter scores. It leaves out this Setup page, but it isn’t a lock, so only share it with the group.')),
      h('h2', {}, 'Start over'), h('div.card', {}, h('p', { style: 'margin:0 0 8px' }, 'Clears every score, for everyone. Use it after trying things out, before the first round.'),
        !wipe ? h('button.quiet.a', { id: 'wipe', onclick: () => { wipe = true; draw(true); } }, 'Clear all scores') : h('div.row', {},
          h('button.ta', { id: 'wipe2', onclick: () => { for (const m of ALL_MATCHES) for (let n = m.first; n < m.first + m.len; n++) if (store.hole(m.id, n)) store.score(m.id, n, 'x'); wipe = false; draw(true); } }, `Yes, clear ${MATCHES.reduce((n, m) => n + wins(holes(m)), 0)} holes`),
          h('button.quiet', { id: 'wipe0', onclick: () => { wipe = false; draw(true); } }, 'Keep them')))];
  }

  // ---- dragging: works with a mouse, the grip on a phone, or press-and-hold on a phone
  addEventListener('pointerdown', e => {
    const c = e.target.closest?.('.chip'); if (!c || e.button || drag) return;
    const grip = !!e.target.closest('.grip'); drag = { id: e.pointerId, pid: c.dataset.p, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, touch: e.pointerType !== 'mouse', free: grip || e.pointerType === 'mouse', on: false };
    if (!drag.free) drag.t = setTimeout(() => { if (drag) lift(); }, 280);
  });
  function lift() {
    drag.on = true; const c = document.getElementById('c-' + drag.pid); if (!c) return void drop(false);
    drag.g = c.cloneNode(true); drag.g.removeAttribute('id'); drag.g.classList.add('ghost'); document.body.append(drag.g); c.classList.add('lift'); navigator.vibrate?.(15); place();
    const roll = () => { if (!drag?.on) return; const y = drag.cy, H = innerHeight - 70; if (y < 80) scrollBy(0, -9); else if (y > H - 60) scrollBy(0, 9); place(); requestAnimationFrame(roll); }; roll();
  }
  function place() {
    drag.g.style.left = drag.cx + 'px'; drag.g.style.top = drag.cy + 'px';
    const z = document.elementFromPoint(drag.cx, drag.cy)?.closest('[data-zone]') || null;
    if (z !== drag.z) { drag.z?.classList.remove('over'); z?.classList.add('over'); drag.z = z; }
  }
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return; drag.cx = e.clientX; drag.cy = e.clientY;
    const far = Math.hypot(drag.cx - drag.x, drag.cy - drag.y) > 6;
    if (drag.on) place(); else if (far && drag.free) lift(); else if (far) { clearTimeout(drag.t); drag = null; }
  });
  function drop(ok) { const d = drag; drag = null; if (!d) return; clearTimeout(d.t); d.g?.remove(); d.z?.classList.remove('over'); document.getElementById('c-' + d.pid)?.classList.remove('lift');
    if (d.on) { if (ok && d.z && cfg.players?.[d.pid]) move(d.pid, d.z.dataset.zone); draw(true); } else if (ok) edit(d.pid); }
  addEventListener('pointerup', e => { if (drag?.id === e.pointerId) drop(true); });
  addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) drop(false); });
  addEventListener('touchmove', e => { if (drag?.on) e.preventDefault(); }, { passive: false });
  addEventListener('contextmenu', e => { if (e.target.closest?.('.chip')) e.preventDefault(); });

  // ---- messages about the connection and unsent scores
  function notices() {
    const out = [], n = store.pendingHoles, clock = new Date(store.synced).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (store.denied) return [h('div.note.bad', {}, 'This link isn’t working. Check that you opened the whole link you were sent.')];
    for (const c of store.conflicts) { const [id, hn] = c.k.split('/h'), m = MATCHES.find(x => x.id === id); if (!m) continue; const w = r => r === 'x' ? 'no score' : r === 'h' ? 'halved' : `${team(r)} won`;
      out.push(h('div.note.bad', { role: 'alert' }, h('b', {}, `${m.name}, hole ${hn}: two different scores. `), `${sideText(m, 'a')} vs ${sideText(m, 'b')}. Someone else saved “${w(c.theirs)}”. You entered “${w(c.mine)}”. Which is right?`,
        h('div.row', {}, h('button', { onclick: () => store.resolve(c.k, false) }, `Keep “${w(c.theirs)}”`), h('button', { onclick: () => store.resolve(c.k, true) }, `Use “${w(c.mine)}”`)))); }
    const what = n ? `${n} score${n > 1 ? 's' : ''}` : 'Your setup changes';
    if (store.failed) out.push(h('div.note.bad', {}, `${what} couldn’t be saved to the shared board. Still kept on this phone. Tell whoever set this up.`));
    else if (store.pending && !store.live) out.push(h('div.note', {}, `No signal. ${what} ${n === 1 ? 'is' : 'are'} kept on this phone and will send by ${n === 1 ? 'itself' : 'themselves'} when you’re back.`));
    else if (!store.live && store.loaded && slow) out.push(h('div.note', {}, `No signal. Showing scores from ${clock}.`));
    if (!store.storageOk) out.push(h('div.note.bad', {}, 'This browser won’t let the page keep unsent scores. Leave the page open until they’re sent, or turn off private browsing.'));
    return out;
  }
  // Never redraw between finger down and tap: replacing the button under a finger would lose the tap.
  let slow = false, noteKey = '', down = 0, owed = false;
  addEventListener('pointerdown', () => { down = Date.now(); }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { down = 0; if (owed) draw(); }, 60), true);
  function draw(force) {
    if (!store) return;
    if (!force && Date.now() - down < 4000) { owed = true; return; }
    owed = false;
    cfg = store.config(); fit(); document.title = cfg.name ? `${cfg.name} leaderboard` : 'Golf weekend leaderboard'; const ns = notices(), key = ns.map(n => n.textContent).join('|');
    if (key !== noteKey) { noteKey = key; $('#notices').replaceChildren(...ns); }
    const v = R.view, p = me(), playing = v === 'score' && p && MATCHES.some(m => m.id === R.id && inMatch(m, p.id)), tab = playing || (p && v === 'score' && !R.id) ? 'me' : v === 'match' || (p && v === 'score') ? 'matches' : v;
    $('#tabs').replaceChildren(...[...(p ? [['me', 'My match']] : []), ['board', 'Leaderboard'], ['matches', 'Matches'], ['course', 'Courses'], ...(p ? [] : [['score', 'Score']]), ...(mem.get('setup') ? [['setup', 'Setup']] : [])].map(([k, n]) => h('a', { href: link(k), 'aria-current': k === tab ? 'page' : null }, icon(k), n)));
    $('#tabs').hidden = !p && meId !== '-' && v !== 'setup' && v !== 'course';      // nothing to open until a name is picked
    // Don't redraw setup under someone who is typing or dragging.
    const f = document.activeElement; if (v === 'setup' && !force && (drag || (f && /INPUT|TEXTAREA|SELECT/.test(f.tagName) && $('#view').contains(f)))) return;
    let kids;
    if (!store.loaded) kids = [h('p.empty', {}, store.denied ? '' : slow ? 'Can’t reach the scores yet. Still trying…' : 'Loading…')];
    else if (!store.remote?.config) kids = [h('p.empty', {}, 'This event hasn’t been set up yet.'), v === 'setup' && h('button.gold', { onclick: () => store.setup({ 'teams/a/name': 'Team 1', 'teams/b/name': 'Team 2' }) }, 'Start setup')];
    else if (v === 'course') kids = courseView(R.id);
    else if (v !== 'setup' && !p && meId !== '-') kids = whoView();
    else if (v !== 'setup' && p && tut != null) kids = tutorial();
    else kids = { me: p ? meView : board, board, matches, setup, match: () => matchView(R.id), score: () => R.id ? scoreView(R.id) : p ? meView() : pickTeam() }[v]?.() || board();
    const id = f?.id; $('#view').replaceChildren(...kids.flat(9).filter(Boolean)); if (id && f !== document.activeElement) document.getElementById(id)?.focus({ preventScroll: true });
    syncGeo();
  }
  document.addEventListener('click', e => { if (R.view === 'setup' && e.target.closest?.('#view button:not(#copy)')) setTimeout(() => draw(true), 0); });
  document.addEventListener('focusout', () => setTimeout(() => R.view === 'setup' && draw(), 0));
  function route() {
    const old = R; R = parse();
    if (!R.key) { $('#view').replaceChildren(h('h1', {}, 'Golf weekend leaderboard'), h('p', {}, 'Open the full link you were sent to see the scores.')); return; }
    if (R.view === 'setup') mem.set('setup', '1');
    if (!store || old.key !== R.key) { if (store) return location.reload(); myTeam = mem.get('team'); meId = mem.get('me') || null; tut = meId && meId !== '-' && !mem.get('tut') ? 0 : null; globalThis.rcStore = store = new Store(RC_DB, R.key, () => draw()); setTimeout(() => { slow = true; draw(); }, 6000); }
    if (R.view !== 'course') backTo = null; else if (old.view === 'score' && old.id) backTo = old.id;
    if (old.view !== R.view && R.view !== 'me') tut = null;      // a tab tapped during the how-to should open
    if (old.view !== R.view || old.id !== R.id) { sel = null; last = null; wipe = false; addMsg = ''; sure = ''; scrollTo(0, 0); }
    draw(true);
  }
  addEventListener('hashchange', route); route();
  if ('serviceWorker' in navigator && isSecureContext) {
    const had = navigator.serviceWorker.controller;      // a newer version just arrived: switch to it, unless someone is mid-setup or has unsent scores
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && R.view !== 'setup' && store && !store.pending && !store.conflicts.length) location.reload(); });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
