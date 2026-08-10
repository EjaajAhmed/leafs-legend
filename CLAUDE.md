# CLAUDE.md — Leafs Streak Game

## What this is
A browser game: show an NHL player, the user guesses whether that player ever
played a game for the Toronto Maple Leafs. Correct guesses extend a streak; one
wrong answer ends the run. A decade selector controls which era of players
appears. Inspired by 82-0.com, but a simpler binary yes/no streak (closer in
mechanic to Immaculate Grid).

Fan project — do NOT use official NHL/Leafs logos or wordmarks. Team names as
plain text are fine.

## Current scope (MVP)
- The question is always "did this player EVER play a game for the Leafs?" The
  decade only filters which players appear.
- Client-side only: no accounts, no backend, no leaderboard yet.
- Planned upgrade, do NOT build yet: decade-specific answers ("did they play for
  the Leafs *during* this decade?").

## Stack
- Web: Next.js + React + TypeScript + Tailwind. Static / client-side. Deploy on Vercel.
- ETL: Python. One-time scripts that build the dataset — not part of the runtime.
- Live streak in React state; best streak in localStorage.
- No FastAPI / Supabase yet. Add them only if we build a global leaderboard that
  needs server-side answer validation.

## Data — read before touching anything data-related
The game ships a pre-built static dataset at `web/public/players.json`. The game
NEVER calls a live API at runtime. All data work happens offline in the ETL step.

Two sources, combined offline:
- NHL API (`https://api-web.nhle.com`, no key) — source of truth for NHL rosters;
  use for recent seasons. Key endpoints: `/v1/roster/{TEAM}/{SEASON}` (e.g.
  `TOR` / `20232024`) and `/v1/player/{id}/landing` (career team-by-team history).
- Hockey Databank CSVs — deep historical coverage. The copy we use
  (github.com/rippinrobr/hockey-databank) actually runs through the 2017-18
  season, but per the cutover we only USE it for seasons ≤ 2010-11.

Critical rule: the two sources overlap in time and don't perfectly agree. Assign
each SEASON to exactly one source by a cutover year (suggested: Databank for
seasons ≤ 2010–11, NHL API for ≥ 2011–12). Then derive each player's `everLeaf`,
`leafDecades`, and `decadesActive` from the union of their per-season records.
Never blend the two sources for the same season.

Dataset entry shape:
```json
{
  "id": 0, "name": "", "position": "",
  "decadesActive": [], "everLeaf": false, "leafDecades": [],
  "leafGP": 0, "careerGP": 0, "teamCount": 0, "iconic": false
}
```
Field notes (all counts are NHL regular-season games; playoff-only stints are
not counted — negligible in practice):
- `leafGP` — regular-season games played *for the Leafs* (0 for non-Leafs).
- `careerGP` — total NHL regular-season games (also the ≥100 pool filter).
- `teamCount` — distinct NHL teams the player appeared for (across both sources;
  `TOR`==`Toronto Maple Leafs`).
- `iconic` — is this an instantly-recognizable player? Derived: in the Hall of
  Fame, or high career production. Used to keep obvious legends out of hardcore.

Player pool: filter to recognizable players (career games played ≥ ~100) so the
game tests recognition, not obscure trivia.

Verify the data — it IS the game. After any dataset build, spot-check known
players: Sundin / Matthews / Gilmour → Leaf true; McDavid / Crosby → false.

## Difficulty modes
The player pool the game draws from depends on a mode. Both modes still respect
the decade selector; mode only changes *which* players are eligible. The extra
`players.json` fields (`leafGP`, `careerGP`, `teamCount`, `iconic`) exist so the
client filters the pool with no rebuild.

- **Casual** — the full recognizable pool (`careerGP` ≥ ~100). Obvious answers
  are fine here; fame helps the player.
- **Hardcore** — strip the gimmes on both sides:
  - **Leaf (YES) players:** eligible only if `leafGP` < 82 — i.e. less than
    roughly one full season as a Leaf (the "cup of coffee" Leafs that are easy
    to forget). No team-count restriction on Leaf players.
  - **Non-Leaf (NO) players:** eligible only if `teamCount` > 3 **and** not
    `iconic` — well-travelled journeymen you can't rule out at a glance, with
    obvious legends (e.g. Gretzky, who alone played 4 teams) excluded.

Thresholds (82 games, 3 teams) are client-side knobs; tune without rebuilding.

**Answer balance:** Leafs are a minority of the pool (~20% hardcore, ~16%
casual), so uniform random selection buries them under non-Leafs. The picker
biases toward Leafs to a target rate (`LEAF_APPEARANCE_RATE`, default 0.4) in
both modes — more balanced, but intentionally below 0.5 so "No" can't be a
coin-flip default.

## Structure
```
/etl                        Python — builds players.json from the two sources
/web                        Next.js app
/web/public/players.json    generated dataset (committed)
/docs                       deeper reference (data schema, cutover decision)
```

## Commands
- ETL build: `python3 etl/build_players.py` (add `--refresh` to re-pull the NHL
  modern side; otherwise it reuses `etl/data/modern_cache.json`). Needs the
  Databank CSVs first: `bash etl/fetch_databank.sh`. Stdlib only, no venv.
- ETL probes (data-first checks): `python3 etl/probe_nhl.py`,
  `python3 etl/probe_databank.py`, `python3 etl/reconcile.py`
- Web dev: `cd web && npm run dev`
- Web build: `cd web && npm run build`

## Working style
- Provide complete, copy-pasteable files, not partial diffs.
- Terminal commands without inline comments.
- Confirm a fix works before writing docs about it.
- Build data-first: probe the APIs and validate the dataset before building any
  game UI on top of it.
