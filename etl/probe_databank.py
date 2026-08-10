#!/usr/bin/env python3
"""
probe_databank.py — data-first probe of the Hockey Databank CSVs.

Goal (NOT the real ETL): prove the Databank works as the historical source and
show the exact shape of "which team, which season" for a player.

The CSVs come from the Hockey Databank project (end-of-season files), mirrored
at https://github.com/rippinrobr/hockey-databank . Download the ones we need
into etl/data/ (see fetch_databank.sh), then run:  python3 etl/probe_databank.py

Stdlib only — no pandas. Files are latin-1 (contains accented names).
"""

import csv
import os
from collections import Counter

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")

# The franchise that is the Maple Leafs uses tmID 'TOR' from 1927 on. Its
# earlier names (Arenas 'TOA', St. Patricks 'TRS') share franchID 'TOR' but are
# NOT the "Maple Leafs" — so we key Leaf detection on tmID, not franchID.
LEAF_TMID = "TOR"

LEAF_PROBE = "sundima01"      # Mats Sundin — known Leaf
NON_LEAF_PROBE = "gretzwa01"  # Wayne Gretzky — known non-Leaf


def load(name):
    path = os.path.join(DATA_DIR, name)
    with open(path, newline="", encoding="latin-1") as fh:
        return list(csv.DictReader(fh))


def season_str(year_int):
    """Databank year 2010 -> '20102011' (matches NHL API season format)."""
    return f"{year_int}{year_int + 1}"


def rule(t):
    print("\n" + "=" * 78 + "\n" + t + "\n" + "=" * 78)


def played(row):
    gp = int(row.get("GP") or 0)
    pgp = int(row.get("PostGP") or 0)
    return gp + pgp > 0


def player_records(pid, scoring, goalies):
    recs = [r for r in scoring if r["playerID"] == pid]
    recs += [r for r in goalies if r["playerID"] == pid]
    recs.sort(key=lambda r: (int(r["year"]), r["stint"]))
    return recs


def show_player(pid, master, scoring, goalies):
    m = master.get(pid, {})
    name = f"{m.get('firstName','?')} {m.get('lastName','?')}"
    rule(f"PLAYER  {pid}  {name}  (pos {m.get('pos')})")
    recs = player_records(pid, scoring, goalies)
    print("year season   stint tmID lg   GP PostGP")
    for r in recs:
        print(f"{r['year']} {season_str(int(r['year']))} {r['stint']:>4s}  "
              f"{r['tmID']:4s} {r['lgID']:4s} {str(r.get('GP') or 0):>3s} "
              f"{str(r.get('PostGP') or 0):>5s}")
    leaf_years = sorted({int(r["year"]) for r in recs
                         if r["tmID"] == LEAF_TMID and r["lgID"] == "NHL" and played(r)})
    print(f"\nDERIVED  everLeaf = {len(leaf_years) > 0}")
    if leaf_years:
        print(f"         leaf seasons = {[season_str(y) for y in leaf_years]}")


def main():
    print("Hockey Databank data-first probe")
    print(f"data dir: {DATA_DIR}")

    master_rows = load("Master.csv")
    scoring = load("Scoring.csv")
    goalies = load("Goalies.csv")
    teams = load("Teams.csv")
    master = {r["playerID"]: r for r in master_rows}

    rule("TABLES & THE FIELDS THAT MATTER")
    print("""Relevant tables for "which team did a player play for, in which season":
  Master.csv   playerID -> firstName,lastName,pos,firstNHL,lastNHL  (identity)
  Scoring.csv  playerID,year,stint,tmID,lgID,GP,PostGP  (SKATERS: team-season)
  Goalies.csv  playerID,year,stint,tmID,lgID,GP,PostGP  (GOALIES: team-season)
  Teams.csv    year,tmID,franchID,name  (tmID/year -> full team name)

  season key:  year is a single int; 2010 == the 2010-11 season.
  team key:    tmID is an abbreviation ('TOR'); NO team name needed for logic.
  mid-season trades: multiple rows per year via 'stint' (1,2,3...).
  NOTE: skaters and goalies live in SEPARATE tables — union both per player.""")

    # Coverage
    sc_years = [int(r["year"]) for r in scoring if r["year"]]
    rule("COVERAGE")
    print(f"Scoring year range: {min(sc_years)} .. {max(sc_years)} "
          f"(i.e. through the {season_str(max(sc_years))} season)")
    yc = Counter(int(r["year"]) for r in scoring)
    print("rows/year 2009-2017:", {y: yc.get(y, 0) for y in range(2009, 2018)})
    lg = Counter(r["lgID"] for r in scoring)
    print("leagues present:", dict(lg), "-> we keep lgID == 'NHL'")
    print("\n** CLAUDE.md says Databank 'stops updating ~2011'. This copy actually")
    print("   runs through 2017-18. The <=2010-11 cutover is still valid (within")
    print("   coverage), but the coverage note is stale. See reconcile.py / docs.")

    # Toronto franchise mapping
    rule("TORONTO FRANCHISE tmIDs (Teams.csv)")
    tor = {}
    for r in teams:
        if "Toronto" in r["name"]:
            k = (r["tmID"], r["name"], r["franchID"])
            y = int(r["year"])
            tor.setdefault(k, [y, y])
            tor[k][0] = min(tor[k][0], y)
            tor[k][1] = max(tor[k][1], y)
    for (tm, name, fr), (y0, y1) in sorted(tor.items(), key=lambda x: x[1][0]):
        star = "  <-- Maple Leafs" if tm == LEAF_TMID else ""
        print(f"  tmID={tm:4s} franchID={fr:4s} {y0}-{y1}  {name}{star}")

    show_player(LEAF_PROBE, master, scoring, goalies)
    show_player(NON_LEAF_PROBE, master, scoring, goalies)

    rule("SUMMARY — fields we'll use to build players.json (Databank side)")
    print("""
  identity:      Master.csv  playerID, firstName, lastName, pos
  team-seasons:  Scoring.csv + Goalies.csv rows for that playerID
                   year (int, start year) ; tmID ; lgID=='NHL' ; GP ; PostGP
  everLeaf     = any NHL row with tmID == 'TOR' and (GP+PostGP) > 0
  leafDecades  = decades of those TOR seasons
  decadesActive= decades of all NHL seasons

  CROSS-SOURCE JOIN WARNING: Databank playerID ('sundima01') has NO relation to
  the NHL API numeric id (8479318). The two sources can only be matched by
  name (+ pos / birth year to disambiguate). This is the main ETL risk.""")


if __name__ == "__main__":
    main()
