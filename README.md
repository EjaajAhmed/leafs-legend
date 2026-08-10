# Leafs Streak Game

A browser game: shown an NHL player, guess whether they *ever* played a game for
the Toronto Maple Leafs. Correct guesses extend a streak; one wrong answer ends
the run. See [CLAUDE.md](./CLAUDE.md) for full scope and rules.

> **Status: data-first phase.** We are validating the two data sources before
> building the ETL or the game UI. Nothing here is the final pipeline yet.

## Layout
```
/etl    Python scripts that (will) build web/public/players.json from two sources
/web    Next.js app — placeholder for now, not scaffolded yet
/docs   data-schema and cutover-decision notes
```

## Data sources
- **NHL API** (`https://api-web.nhle.com`, no key) — source of truth for recent
  seasons. Endpoints used: `/v1/roster/{TEAM}/{SEASON}`, `/v1/player/{id}/landing`.
- **Hockey Databank CSVs** — deep historical coverage, stops updating ~2011.

The two sources are combined offline by a season-level cutover (see CLAUDE.md).
The game ships a static `players.json` and never calls an API at runtime.

## ETL
Stdlib only — no install step. Build the dataset:
```
bash etl/fetch_databank.sh          # download the Databank CSVs -> etl/data/
python3 etl/build_players.py        # -> web/public/players.json (uses NHL API)
```
`build_players.py` combines the two sources by the season cutover, merges
cutover-spanning players across sources (birth-year confirmed), derives every
field, and prints the mandated spot-checks. Add `--refresh` to re-pull the NHL
modern side (otherwise `etl/data/modern_cache.json` is reused).

Data-first probes (show the raw source shapes, no dataset build):
```
python3 etl/probe_nhl.py            # NHL API: roster + one Leaf + one non-Leaf
python3 etl/probe_databank.py       # Databank: coverage, TOR mapping, samples
python3 etl/reconcile.py            # compare both sources across the ~2011 cutover
```

### Monthly auto-update
`.github/workflows/update-data.yml` re-runs the ETL on the 1st of each month
(and on manual dispatch), commits `players.json` if it changed, and pushes —
which triggers a Vercel redeploy. The build exits non-zero on failed spot-checks
or a collapsed player count, so a bad data pull never gets committed.

## Commands
- ETL build: _TBD_
- Web dev: `cd web && npm run dev` _(after web is scaffolded)_
- Web build: `cd web && npm run build`
