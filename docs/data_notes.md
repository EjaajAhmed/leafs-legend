# Data notes — source shapes & the fields for players.json

Written during the data-first phase. Backed by `etl/probe_nhl.py`,
`etl/probe_databank.py`, `etl/reconcile.py` (all stdlib, re-runnable).

## The one-line takeaway
Both sources work and **agree on Leafs seasons in their overlap**. Each answers
"which team, which season, how many games" — but with different keys, different
season encodings, and (critically) **no shared player id**.

## Source A — NHL API (`https://api-web.nhle.com`, no key)
- `/v1/roster/{TEAM}/{SEASON}` (e.g. `TOR`/`20232024`) → `{forwards,defensemen,
  goalies}`, each a list of `{id, firstName.default, lastName.default,
  positionCode, ...}`. Gives **ids per team-season**, but no career history.
- `/v1/player/{id}/landing` → identity + **`seasonTotals[]`** = the history.
  Each row: `season` (int `20232024`), `gameTypeId` (2=regular, 3=playoffs),
  `gamesPlayed`, `teamName.default`, `leagueAbbrev`, `sequence`.
- `careerTotals.regularSeason.gamesPlayed` → the career-GP pool filter.

Gotchas found:
- `seasonTotals` mixes **all leagues** (NHL, junior, WJC, Olympics…). **Keep
  only `leagueAbbrev == "NHL"`.**
- One season yields **multiple rows**: split by `gameTypeId` (reg/playoff) and by
  team when traded mid-season (`sequence`).
- **Team is only a name string** — `teamName.default == "Toronto Maple Leafs"`.
  There is **no teamId/abbrev** in these rows. That string is the only Leaf
  signal on this side.
- Names are localized dicts: use `.default`.

## Source B — Hockey Databank CSVs
Repo: `github.com/rippinrobr/hockey-databank` (Yahoo-group end-of-season files).
Fetch with `etl/fetch_databank.sh` → `etl/data/*.csv` (latin-1, no pandas needed).

Relevant tables:
| table | key columns | role |
|-------|-------------|------|
| `Master.csv`  | `playerID, firstName, lastName, pos` | identity |
| `Scoring.csv` | `playerID, year, stint, tmID, lgID, GP, PostGP` | **skater** team-seasons |
| `Goalies.csv` | `playerID, year, stint, tmID, lgID, GP, PostGP` | **goalie** team-seasons |
| `Teams.csv`   | `year, tmID, franchID, name` | tmID→team name |

Gotchas found:
- `year` is a **single int**: `2010` == the **2010-11** season (NHL API would say
  `20102011`).
- Team is a clean abbreviation **`tmID`** — much easier than the NHL side.
  **Leaf = `tmID == "TOR"`**, which is exactly the Maple Leafs (1927-2017). The
  same franchise's earlier names (Arenas `TOA`, St. Pats `TRS`) share
  `franchID == "TOR"` — so match on **tmID, not franchID.**
- **Skaters and goalies are separate tables** — union both per player.
- `lgID` includes WHA/PCHA/NHA — **keep `lgID == "NHL"`.**
- Mid-season trades → multiple rows via `stint` (mirrors NHL `sequence`).

## Surprising / important
1. **Coverage is NOT "~2011".** This Databank copy runs **1909 → 2017-18**
   (dense, ~1050 rows/year through 2017). CLAUDE.md's "stops updating ~2011" is
   **stale** for this dataset. The cutover choice is still fine (see below), but
   the note should be corrected. **← decision for you.**
2. **No shared join key.** Databank `playerID` (`sundima01`) is unrelated to the
   NHL numeric `id` (`8479318`). The ETL must **match players by name** (+ pos /
   birth year to disambiguate). This is the biggest risk and needs a plan.
3. Reconciliation of 3 cutover-spanning Leafs (Kessel, Phaneuf, Bozak) →
   **zero disagreements** on Leafs seasons across the entire overlap.

## Cutover decision (CLAUDE.md rule)
Rule stands: **start-year ≤ 2010 → Databank; ≥ 2011 → NHL API.** It sits well
inside both sources' coverage and reconciliation shows they agree at the seam,
so either source yields the same `everLeaf`. Never blend a single season.
Only correction needed: fix the "stops ~2011" wording (actual end = 2017-18).

## Fields → players.json
Target shape:
`{ id, name, position, decadesActive[], everLeaf, leafDecades[], leafGP, careerGP, teamCount, iconic }`.

Everything below is regular-season only (playoff-only stints ignored — negligible).
Per player, from the **cutover union** of NHL rows (Databank for seasons ≤2010-11,
NHL API for ≥2011-12; no season counted twice):
- `everLeaf` = `leafGP > 0`. Leaf = Databank `tmID=="TOR"` **or** modern NHL
  club-stats under `TOR`.
- `leafGP` = regular-season games played for the Leafs.
- `careerGP` = total regular-season games (also the ≥100 pool filter).
- `teamCount` = distinct NHL team codes across both sources (`TOR`==`TOR`).
- `iconic` = Hall of Fame (Databank `Master.hofID`) **or** high career production
  (points/GP threshold, so active superstars like McDavid/Crosby are caught).
- `decadesActive` / `leafDecades` = decades of all / Leaf seasons (label `"1990s"`).
- `id` = NHL numeric id where available; Databank-only players get a synthetic id
  in a reserved range (deterministic per build).

## Difficulty modes (client filters the pool; no rebuild)
- **Casual** — full recognizable pool (`careerGP` ≥ ~100).
- **Hardcore**:
  - Leaf players eligible iff `leafGP < 82` (< ~1 season; the forgettable Leafs).
  - Non-Leaf players eligible iff `teamCount > 3` **and** not `iconic`
    (well-travelled journeymen; obvious legends excluded — note Gretzky played 4
    teams, so the `iconic` guard is what keeps him out, not the team count).

## Open questions for the real ETL
- Name-matching strategy across sources (accents, Jr., nicknames, duplicates).
- Canonical id for Databank-only players.
- Do playoff-only appearances count as "played for the Leafs"? (Currently yes:
  GP+PostGP>0.)
