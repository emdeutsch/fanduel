#!/usr/bin/env python3
"""
Map FanDuel team IDs to NFL abbreviations by analyzing known players.
"""
import os
import json
import sys
from collections import defaultdict

def load_config(path: str) -> dict:
    try:
        with open(path, "r") as f:
            return json.load(f)
    except Exception:
        return {}

# Known player-to-team mappings for 2024-2025 season
KNOWN_PLAYERS = {
    # Quarterbacks
    "Patrick Mahomes": "KC",
    "Jalen Hurts": "PHI",
    "Josh Allen": "BUF",
    "Lamar Jackson": "BAL",
    "Joe Burrow": "CIN",
    "Dak Prescott": "DAL",
    "Justin Herbert": "LAC",
    "Aaron Rodgers": "NYJ",
    "Geno Smith": "SEA",
    "Jared Goff": "DET",
    "Jordan Love": "GB",
    "Kirk Cousins": "ATL",
    "Caleb Williams": "CHI",
    "C.J. Stroud": "HOU",
    "Trevor Lawrence": "JAX",
    "Sam Darnold": "MIN",
    "Baker Mayfield": "TB",
    "Kyler Murray": "ARI",
    "Tua Tagovailoa": "MIA",
    "Russell Wilson": "PIT",
    "Daniel Jones": "NYG",
    "Drake Maye": "NE",
    "Jayden Daniels": "WSH",
    "Will Levis": "TEN",
    "Gardner Minshew": "LV",
    "Bo Nix": "DEN",
    "Bryce Young": "CAR",
    "Derek Carr": "NO",
    "Jameis Winston": "CLE",

    # RBs
    "Christian McCaffrey": "SF",
    "Jonathan Taylor": "IND",
    "Derrick Henry": "BAL",
    "Saquon Barkley": "PHI",
    "Breece Hall": "NYJ",
    "Bijan Robinson": "ATL",
    "Josh Jacobs": "GB",
    "De'Von Achane": "MIA",
    "Jahmyr Gibbs": "DET",
    "Kenneth Walker": "SEA",
    "Alvin Kamara": "NO",
    "James Cook": "BUF",
    "Joe Mixon": "HOU",
    "David Montgomery": "DET",
    "Rachaad White": "TB",

    # WRs
    "Tyreek Hill": "MIA",
    "CeeDee Lamb": "DAL",
    "Justin Jefferson": "MIN",
    "Ja'Marr Chase": "CIN",
    "Amon-Ra St. Brown": "DET",
    "A.J. Brown": "PHI",
    "Davante Adams": "NYJ",
    "Cooper Kupp": "LAR",
    "Stefon Diggs": "HOU",
    "Garrett Wilson": "NYJ",
    "Nico Collins": "HOU",
    "Deebo Samuel": "SF",
    "Mike Evans": "TB",
    "Chris Olave": "NO",
    "D.K. Metcalf": "SEA",
}

def main() -> int:
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    config_path = os.path.join(root, "config.json")
    config = load_config(config_path)

    email = config.get("fanduel_email") or ""
    password = config.get("fanduel_password") or ""
    basic = config.get("basic_auth_token") or ""
    x_token = config.get("x_auth_token") or ""

    if not x_token:
        print("Error: x_auth_token not found in config.json", file=sys.stderr)
        return 1

    try:
        import southpaw
    except Exception as e:
        print(f"southpaw not installed: {e}", file=sys.stderr)
        return 2

    try:
        print("Connecting to FanDuel...")
        fd = southpaw.Fanduel(email, password, basic, x_token)

        print("Fetching player pool...")
        contests = fd.easy_get_contests()
        if not contests or len(contests) == 0:
            print("No contests found", file=sys.stderr)
            return 3

        players = contests[0]['entries'][0]['available_players']
        print(f"Found {len(players)} players\n")

        team_id_mapping = {}

        for player in players:
            first = player.get('first_name', '')
            last = player.get('last_name', '')
            full_name = f"{first} {last}".strip()

            if full_name in KNOWN_PLAYERS:
                expected_team = KNOWN_PLAYERS[full_name]

                team_data = player.get('team', {})
                if isinstance(team_data, dict):
                    team_ref = team_data.get('_members', [])
                    if team_ref:
                        team_id = team_ref[0]

                        if team_id in team_id_mapping:
                            if team_id_mapping[team_id] != expected_team:
                                print(f"WARNING: Team ID {team_id} mapped to both {team_id_mapping[team_id]} and {expected_team}")
                        else:
                            team_id_mapping[team_id] = expected_team
                            print(f"✓ Team ID {team_id:>2} = {expected_team:>3} (from {full_name})")

        print(f"\n\n=== FINAL MAPPING ({len(team_id_mapping)} teams) ===\n")
        print("NFL_ID_MAP = {")
        for team_id in sorted(team_id_mapping.keys(), key=lambda x: int(x) if x.isdigit() else 999):
            abbr = team_id_mapping[team_id]
            print(f'    "{team_id}": "{abbr}",')
        print("}")

        # Check which teams are missing
        all_nfl_teams = set(KNOWN_PLAYERS.values())
        found_teams = set(team_id_mapping.values())
        missing = all_nfl_teams - found_teams

        if missing:
            print(f"\n\nMissing teams (no known players found): {sorted(missing)}")

        return 0

    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        return 4

if __name__ == "__main__":
    sys.exit(main())
