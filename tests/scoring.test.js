// Run: tests/run.sh   (uses the JavaScript engine built into macOS)
load('scoring.js');
const S = globalThis.Scoring; let pass = 0, fail = 0;
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) pass++; else { fail++; print('FAIL ' + name + '\n  got  ' + g + '\n  want ' + w); } };
// "a b h ." per hole; "." = not entered
const st = (s, n) => { const x = S.matchStatus([...s.replace(/ /g, '')].map(c => c === '.' ? null : c), n); return [x.text, x.final, x.winner, x.leader]; };
const m = (name, s, n, text, final, winner, leader) => eq(name, st(s, n), [text, final, winner, leader]);

m('not started', '', 18, 'Not started', false, null, null);
m('1 up after one', 'a', 18, '1 UP thru 1', false, null, 'a');
m('2 up thru 6', 'aahbha' + '', 18, '2 UP thru 6', false, null, 'a');
m('all square', 'abh', 18, 'All square thru 3', false, null, null);
m('18: 3&2', 'aaahhhhhhhhhhhhh', 18, '3&2', true, 'a', 'a');
m('18: 3 up with 3 left is not over', 'aaahhhhhhhhhhhh', 18, '3 UP thru 15', false, null, 'a');
m('18: 10&8 is the biggest win', 'bbbbbbbbbb', 18, '10&8', true, 'b', 'b');
m('18: 9 up with 9 left is not over', 'bbbbbbbbb', 18, '9 UP thru 9', false, null, 'b');
m('18: 2&1', 'aahhhhhhhhhhhhhhh', 18, '2&1', true, 'a', 'a');
m('18: 1 up at last', 'ahhhhhhhhhhhhhhhhh', 18, '1 UP', true, 'a', 'a');
m('18: 2 up at last', 'ahhhhhhhhhhhhhhhha', 18, '2 UP', true, 'a', 'a');
m('18: 1 up after 17 plays on', 'ahhhhhhhhhhhhhhhh', 18, '1 UP thru 17', false, null, 'a');
m('18: halved', 'ahhhhhhhhhhhhhhhhb', 18, 'Halved', true, 'h', null);
m('9: 5&4', 'aaaaa', 9, '5&4', true, 'a', 'a');
m('9: 4 up with 5 left', 'aaaa', 9, '4 UP thru 4', false, null, 'a');
m('9: 3&2', 'bbbhhhh', 9, '3&2', true, 'b', 'b');
m('9: 1 up at last', 'hhhhhhhhb', 9, '1 UP', true, 'b', 'b');
m('9: halved', 'hhhhhhhhh', 9, 'Halved', true, 'h', null);
m('holes after the finish are ignored', 'aaaaabbbb', 9, '5&4', true, 'a', 'a');
m('missed hole blocks a result', 'aa.aaa', 9, '5 UP, hole 3 missing', false, null, 'a');
m('missed hole on a full card', 'ahhhhhhh.', 9, '1 UP thru 8', false, null, 'a');
m('correction reopens a match', 'aaaab', 9, '3 UP thru 5', false, null, 'a');
m('all square with a gap', 'a.b', 9, 'All square, hole 2 missing', false, null, null);
eq('back nine names real hole numbers', S.matchStatus(['a', null, 'a'], 9, 10).text, '2 UP, hole 11 missing');
eq('several gaps', S.matchStatus(['a', null, null, 'a'], 9).text, '2 UP, 2 holes missing');
eq('decided at', S.matchStatus([...'aaaaabbbb'], 9).endIndex, 4);
eq('next hole', [S.nextHole([...'ab'], 9), S.nextHole(['a', null, 'b'], 9), S.nextHole([...'aaaaa'], 9)], [2, 1, null]);

const all = (n, w) => Array(n).fill({ final: true, winner: w });
eq('points', S.teamPoints([{ final: true, winner: 'a' }, { final: true, winner: 'h' }, { final: false, winner: null, leader: 'b' }]), { a: 1.5, b: 0.5 });
eq('8 to 8 is a tie', S.overall([...all(8, 'a'), ...all(8, 'b')]).outcome, 'tie');
eq('8.5 wins', S.overall([...all(8, 'a'), ...all(1, 'h'), ...Array(7).fill({ final: false })]).outcome, 'a');
eq('8 is not enough', S.overall([...all(8, 'a'), ...Array(8).fill({ final: false })]).outcome, null);
eq('16 halves tie', S.overall(all(16, 'h')).outcome, 'tie');
const sides = (a, b) => [...Array(a).fill('a'), ...Array(b).fill('b'), ''];
eq('match count', [[6, 6], [8, 8], [0, 0], [5, 6], [9, 7]].map(x => S.shape(sides(...x))), [{ pairs: 3, singles: 6 }, { pairs: 4, singles: 8 }, { pairs: 4, singles: 8 }, { pairs: 3, singles: 6 }, { pairs: 4, singles: 8 }]);
eq('6 a side: 6.5 wins', S.overall([...all(6, 'a'), ...all(1, 'h'), ...Array(5).fill({ final: false })]).outcome, 'a');
eq('6 a side: 6 is not enough', S.overall([...all(6, 'a'), ...Array(6).fill({ final: false })]).outcome, null);
eq('6 to 6 is a tie', S.overall([...all(6, 'a'), ...all(6, 'b')]).outcome, 'tie');
eq('fmt', [0, 0.5, 1, 8.5].map(S.fmtPoints), ['0', '½', '1', '8½']);

eq('handicap parse', ['12', '12.4', '+2', '0', '', 'abc', '99', ' 7 '].map(S.parseHcp), [12, 12.4, -2, 0, null, undefined, undefined, 7]);
eq('handicap show', [12, -2, 0, null].map(S.fmtHcp), ['12', '+2', '0', '–']);
eq('player lines', S.parsePlayers('Dave 12\n\nMary Ann Lee, 8.5\nTiger +3\nNo Handicap\nJ. R. Smith - 20'), [
  { name: 'Dave', hcp: 12 }, { name: 'Mary Ann Lee', hcp: 8.5 }, { name: 'Tiger', hcp: -3 }, { name: 'No Handicap', hcp: null }, { name: 'J. R. Smith', hcp: 20 }]);
eq('group chat paste', S.parsePlayers('Pat Q  - 5 handicap\nLee N(11 hdc) \n@Sam Rivers (18 hdc)\n@~Kim Oduya (15 hdc)\n@~Mo Said (25 hdc(\nBo Lind 14 handicap\nAl Fox (+1 hcp)\nTy Roe hcp 9'), [
  { name: 'Pat Q', hcp: 5 }, { name: 'Lee N', hcp: 11 }, { name: 'Sam Rivers', hcp: 18 }, { name: 'Kim Oduya', hcp: 15 },
  { name: 'Mo Said', hcp: 25 }, { name: 'Bo Lind', hcp: 14 }, { name: 'Al Fox', hcp: -1 }, { name: 'Ty Roe', hcp: 9 }]);
const P = (t, h) => ({ team: t, hcp: h });
eq('balance', S.balance([P('a', 10), P('a', 20), P('b', 8), P('b', 10), P('', 3)]), { a: { n: 2, known: 2, total: 30, avg: 15 }, b: { n: 2, known: 2, total: 18, avg: 9 }, stronger: 'b', gap: 6 });
eq('balance leaves out blanks', S.balance([P('a', 10), P('a', null), P('b', 10)]).a, { n: 2, known: 1, total: 10, avg: 10 });
eq('balance even', S.balance([P('a', 10), P('b', 10)]).stronger, null);
eq('balance empty', S.balance([]).gap, null);

// Brute check: every possible 9-hole card, against a separately written rule.
let bad = 0, N = 9, cards = 3 ** N;
for (let c = 0; c < cards; c++) { const r = []; for (let i = 0, x = c; i < N; i++, x = Math.floor(x / 3)) r.push('abh'[x % 3]);
  let want = null, up = 0;
  for (let i = 0; i < N && !want; i++) { up += r[i] === 'a' ? 1 : r[i] === 'b' ? -1 : 0; const left = N - 1 - i, u = Math.abs(up);
    if (u > left) want = [up > 0 ? 'a' : 'b', left ? u + '&' + left : u + ' UP']; else if (!left) want = ['h', 'Halved']; }
  const g = S.matchStatus(r, N); if (!g.final || g.winner !== want[0] || g.text !== want[1]) bad++; }
eq('all ' + cards + ' nine-hole cards', bad, 0);
print(pass + ' passed, ' + fail + ' failed'); if (fail) quit(1);
