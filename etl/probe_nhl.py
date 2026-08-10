#!/usr/bin/env python3
"""
probe_nhl.py — data-first probe of the NHL public API.

Goal of this script (NOT the real ETL): prove the NHL API works and show the
exact shape of the data we'll build players.json from. It fetches:

  1. The Toronto Maple Leafs roster for a season (default 20232024).
  2. The /landing page for one known Leaf and one known non-Leaf.

For each fetch it saves the raw JSON under etl/samples/ (so you can eyeball the
full structure) and prints a focused summary of the fields that matter for the
game: per-team, per-season NHL history and games-played.

Stdlib only — no pip install. Run:  python3 etl/probe_nhl.py
"""

import json
import os
import sys
import urllib.error
import urllib.request

API = "https://api-web.nhle.com"
SAMPLES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "samples")

# Known players to probe. Matthews = obvious Leaf; McDavid = obvious non-Leaf.
LEAF_PLAYER = ("Auston Matthews", 8479318)
NON_LEAF_PLAYER = ("Connor McDavid", 8478402)

SEASON = "20232024"
TEAM = "TOR"

# NHL gameTypeId: 2 = regular season, 3 = playoffs (1 = preseason).
GAME_TYPE = {2: "regular", 3: "playoffs", 1: "preseason"}


def fetch(path):
    """GET {API}{path} and return parsed JSON."""
    url = API + path
    req = urllib.request.Request(url, headers={"User-Agent": "leafs-legend-probe/0.1"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.load(resp)


def save_sample(name, data):
    os.makedirs(SAMPLES_DIR, exist_ok=True)
    path = os.path.join(SAMPLES_DIR, name)
    with open(path, "w") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    return path


def rule(title):
    print("\n" + "=" * 78)
    print(title)
    print("=" * 78)


def name_of(entry, *keys):
    """Pull a localized name: fields are {'default': 'X', ...} dicts."""
    for k in keys:
        v = entry.get(k)
        if isinstance(v, dict):
            return v.get("default", "")
        if isinstance(v, str):
            return v
    return ""


# --------------------------------------------------------------------------- #
# Roster
# --------------------------------------------------------------------------- #
def probe_roster():
    rule(f"ROSTER  /v1/roster/{TEAM}/{SEASON}")
    data = fetch(f"/v1/roster/{TEAM}/{SEASON}")
    path = save_sample(f"roster_{TEAM}_{SEASON}.json", data)
    print(f"saved raw -> {path}")

    print(f"\ntop-level keys: {list(data.keys())}")
    total = 0
    for group in ("forwards", "defensemen", "goalies"):
        players = data.get(group, [])
        total += len(players)
        print(f"  {group:12s} {len(players)} players")
    print(f"  {'TOTAL':12s} {total} players")

    # One sample entry, full, so the roster player shape is visible.
    sample = data["forwards"][0]
    print(f"\nsample roster entry keys: {list(sample.keys())}")
    print("NOTE: roster entries give id + name + position, but NO career/season")
    print("      history. Per-season history comes from /landing (below).")

    print("\nfirst 6 forwards (id | pos | name):")
    for p in data["forwards"][:6]:
        nm = f"{name_of(p, 'firstName')} {name_of(p, 'lastName')}".strip()
        print(f"  {p['id']}  {p.get('positionCode',''):2s}  {nm}")

    return data


# --------------------------------------------------------------------------- #
# Landing (career/season history)
# --------------------------------------------------------------------------- #
def nhl_season_rows(landing):
    """Return only NHL rows from seasonTotals (drops junior/international)."""
    return [r for r in landing.get("seasonTotals", []) if r.get("leagueAbbrev") == "NHL"]


def probe_landing(label, player_id):
    rule(f"LANDING  {label}  /v1/player/{player_id}/landing")
    data = fetch(f"/v1/player/{player_id}/landing")
    path = save_sample(f"landing_{player_id}.json", data)
    print(f"saved raw -> {path}")

    print(f"\ntop-level keys ({len(data)}): {list(data.keys())}")

    ct = data.get("careerTotals", {})
    reg = ct.get("regularSeason", {})
    pl = ct.get("playoffs", {})
    print("\ncareerTotals:")
    print(f"  regularSeason GP = {reg.get('gamesPlayed')}   playoffs GP = {pl.get('gamesPlayed')}")

    all_rows = data.get("seasonTotals", [])
    leagues = sorted({r.get("leagueAbbrev") for r in all_rows})
    print(f"\nseasonTotals: {len(all_rows)} rows across leagues {leagues}")
    print("  -> we keep only leagueAbbrev == 'NHL'")

    nhl = nhl_season_rows(data)
    print(f"\nNHL rows ({len(nhl)}):  season | gameType | GP | teamName.default")
    print("  (rows split by gameTypeId AND by team when traded mid-season)")
    for r in nhl:
        gt = GAME_TYPE.get(r.get("gameTypeId"), r.get("gameTypeId"))
        team = name_of(r, "teamName")
        print(f"  {r.get('season')}  {gt:9s}  GP={str(r.get('gamesPlayed')):>3s}  {team}")

    # Derive the exact game-relevant fact.
    leaf_seasons = sorted({r.get("season") for r in nhl
                           if name_of(r, "teamName") == "Toronto Maple Leafs"})
    ever_leaf = len(leaf_seasons) > 0
    print(f"\nDERIVED  everLeaf = {ever_leaf}")
    if ever_leaf:
        print(f"         leaf NHL seasons = {leaf_seasons}")
    print("KEY POINT: Leaf detection here is by teamName.default == 'Toronto Maple")
    print("           Leafs'. seasonTotals rows carry NO teamId / teamAbbrev.")

    return data


def main():
    print("NHL API data-first probe")
    print(f"API base: {API}")
    try:
        probe_roster()
        probe_landing(f"LEAF: {LEAF_PLAYER[0]}", LEAF_PLAYER[1])
        probe_landing(f"NON-LEAF: {NON_LEAF_PLAYER[0]}", NON_LEAF_PLAYER[1])
    except urllib.error.URLError as e:
        print(f"\nNETWORK ERROR: {e}", file=sys.stderr)
        return 1

    rule("SUMMARY — fields we'll use to build players.json (NHL side)")
    print("""
  roster/{TEAM}/{SEASON}  -> discover player ids per team-season
      id, firstName.default, lastName.default, positionCode

  player/{id}/landing     -> per-player identity + full season history
      playerId, position, firstName.default, lastName.default
      careerTotals.regularSeason.gamesPlayed   (>= ~100 player-pool filter)
      seasonTotals[] where leagueAbbrev == 'NHL':
          season          (int, e.g. 20232024)
          gameTypeId      (2 regular, 3 playoffs)
          gamesPlayed
          teamName.default  <-- 'Toronto Maple Leafs' is the ONLY Leaf signal

  Derivations:
      everLeaf       = any NHL row with teamName.default == 'Toronto Maple Leafs'
      decadesActive  = decades covering any NHL season
      leafDecades    = decades covering NHL Leafs seasons
""")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
