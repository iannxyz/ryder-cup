# Golf weekend leaderboard

Live match play board for 2 teams of up to 8. Sat Jan 2, 2027 (Oak Glen: scramble front 9, alternate shot back 9) and Sun Jan 3 (Willow Glen: singles).

## How it works
- `scoring.js` match play rules, points, handicap comparison. `tests/run.sh` tests it (no installs needed on a Mac).
- `store.js` live scores, unsent-score queue, "two different scores" check. Speaks Firebase Realtime Database's REST interface.
- `app.js`, `style.css`, `index.html` the screens. `sw.js` lets the page open with no signal.
- `courses.js` white-tee cards and hole shapes (OpenStreetMap, credit required), made by `dev/make_courses.py`.
- `database.rules.json` access rules for Firebase.
- `dev/server.py` stand-in for Firebase on this Mac. `dev/data.json` holds its data, including the real names: never publish it (it is in `.gitignore`).

Links: `…/#KEY` for players, `…/#KEY/setup` for the organizer. Local: `http://localhost:8765/#local-preview/setup`; `#local-test` has made-up players.

## Choices made
- Distance to the green uses the phone's location on the phone only. Nothing about it is stored or sent. It measures to the middle of the mapped green, so it is approximate.
- First visit asks for a name (kept on that phone only), then shows a 3-step how-to and that player's own matches. "I'm just watching" skips it.
- On each publish, raise `V` in `sw.js` and the `?v=` numbers in `index.html` together.
- Players tap who won each hole. Handicaps only compare the teams; they never change a score.
- 1 point per match, half for a halve. The number of matches follows the bigger team: 6 a side is 12 points and 6½ wins; 8 a side is 16 and 8½.
- A skipped hole blocks a final result until it is filled in.
- The Setup page is hidden from the players' link but not locked. Anyone with the link can write scores.

## Approaches considered for hosting (checked Dec 27, 2026)
- claude.ai page with shared data: no. Signed-out visitors get no data, and outside guests can't write unless invited as editors.
- Firebase free plan for scores, page on GitHub Pages: recommended. No card, no player accounts. Address shows the GitHub username; code is public.
- Firebase for both: hides the username, but needs Google's publishing tool installed and signed in.

## Going live (needs the owner's OK first)
1. Owner creates a Firebase project (free Spark plan) and a Realtime Database, locked mode.
2. Paste `database.rules.json` into its Rules tab, with PRIVATE_KEY replaced by a long random key.
3. The key also goes in the link. Never put the real one in this repository.
4. Put the database address in `config.js`, publish the page, without `dev/`.
5. Open `#KEY/setup`, tap Start setup, add players. Then test on real phones, including airplane mode.
