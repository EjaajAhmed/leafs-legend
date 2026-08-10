#!/usr/bin/env python3
"""
reconcile.py — compare NHL API vs Hockey Databank for players who span the
~2011 source cutover, and check whether the two sources agree on Leafs seasons.

For each probe player it computes the set of "Leafs seasons" (by season start
year) from BOTH sources, prints them side by side, applies the CLAUDE.md cutover
(Databank for start-year <= 2010, NHL API for start-year >= 2011), and flags any
disagreement within the window both sources cover (start-year <= 2017).

Requires etl/data/*.csv (run fetch_databank.sh first). NHL side is fetched live.
Stdlib only. Run:  python3 etl/reconcile.py
"""

import csv
import json
import os
import urllib.request

API = "https://api-web.nhle.com"
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")

CUTOVER_LAST_DATABANK_YEAR = 2010   # 2010 == 2010-11 season; >=2011 -> NHL API
DATABANK_LAST_YEAR = 2017           # this Databank copy ends at the 2017-18 season

# Players who played Leafs seasons on BOTH sides of the 2011 cutover.
# (name, NHL API numeric id, Databank playerID)
PROBES = [
    ("Phil Kessel", 8473548, "kesseph01"),
    ("Dion Phaneuf", 8470602, "phanedi01"),
    ("Tyler Bozak", 8475098, "bozakty01"),
]


def fetch_json(path):
    req = urllib.request.Request(API + path, headers={"User-Agent": "leafs-legend-probe/0.1"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.load(resp)


def load_csv(name):
    with open(os.path.join(DATA_DIR, name), newline="", encoding="latin-1") as fh:
        return list(csv.DictReader(fh))


def nhl_leaf_start_years(player_id):
    """Set of season start-years the NHL API says the player was a Leaf (GP>0)."""
    d = fetch_json(f"/v1/player/{player_id}/landing")
    out = set()
    for r in d.get("seasonTotals", []):
        if r.get("leagueAbbrev") != "NHL":
            continue
        team = r.get("teamName", {})
        team = team.get("default") if isinstance(team, dict) else team
        if team == "Toronto Maple Leafs" and (r.get("gamesPlayed") or 0) > 0:
            out.add(int(r["season"]) // 10000)  # 20102011 -> 2010
    return out


def databank_leaf_start_years(pid, scoring, goalies):
    """Set of season start-years the Databank says the player was a Leaf."""
    out = set()
    for r in scoring + goalies:
        if r["playerID"] != pid or r["lgID"] != "NHL" or r["tmID"] != "TOR":
            continue
        if int(r.get("GP") or 0) + int(r.get("PostGP") or 0) > 0:
            out.add(int(r["year"]))
    return out


def season_label(y):
    return f"{y}-{str(y + 1)[-2:]}"


def main():
    print("Reconcile NHL API vs Hockey Databank — Leafs seasons across the ~2011 cutover")
    print(f"cutover: start-year <= {CUTOVER_LAST_DATABANK_YEAR} -> Databank; "
          f">= {CUTOVER_LAST_DATABANK_YEAR + 1} -> NHL API")
    print(f"Databank coverage ends at start-year {DATABANK_LAST_YEAR} "
          f"({season_label(DATABANK_LAST_YEAR)})")

    scoring = load_csv("Scoring.csv")
    goalies = load_csv("Goalies.csv")

    any_disagreement = False
    for name, nhl_id, dbid in PROBES:
        nhl = nhl_leaf_start_years(nhl_id)
        db = databank_leaf_start_years(dbid, scoring, goalies)
        years = sorted(nhl | db)

        print("\n" + "-" * 78)
        print(f"{name}   NHL id={nhl_id}   Databank={dbid}")
        print("  season   Databank  NHL-API   authoritative source   agree?")
        for y in years:
            in_db = "TOR" if y in db else " . "
            in_nhl = "TOR" if y in nhl else " . "
            src = "Databank" if y <= CUTOVER_LAST_DATABANK_YEAR else "NHL API"
            # Both sources cover start-years <= DATABANK_LAST_YEAR.
            if y <= DATABANK_LAST_YEAR:
                agree = "OK" if (y in db) == (y in nhl) else "*** DISAGREE ***"
                if (y in db) != (y in nhl):
                    any_disagreement = True
            else:
                agree = "(NHL-only era)"
            print(f"  {season_label(y):8s}  {in_db:8s}  {in_nhl:7s}  {src:20s}  {agree}")

        # everLeaf as the game would compute it, from the cutover union.
        ever = bool({y for y in db if y <= CUTOVER_LAST_DATABANK_YEAR} |
                    {y for y in nhl if y >= CUTOVER_LAST_DATABANK_YEAR + 1})
        print(f"  => everLeaf (cutover union) = {ever}")

    print("\n" + "=" * 78)
    print("RESULT:", "disagreements found (see ***)" if any_disagreement
          else "no disagreements — sources agree on Leafs seasons in the overlap")
    print("Note: agreement here means the cutover is safe — either source yields")
    print("the same everLeaf. Season-level blending is still forbidden.")


if __name__ == "__main__":
    main()
