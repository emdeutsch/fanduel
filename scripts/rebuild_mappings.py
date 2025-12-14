#!/usr/bin/env python3
"""Build correct team ID mappings by analyzing which players are in which fixtures."""
import os, json, sys
from collections import defaultdict

def load_config(path):
    try:
        with open(path, "r") as f:
            return json.load(f)
    except:
        return {}

# Known NFL teams for star players (2024-2025 season)
PLAYER_TEAMS = {
    "Patrick Mahomes": "KC", "Daniel Jones": "NYG", "Aaron Rodgers": "NYJ",
    "Sam Darnold": "MIN", "Jalen Hurts": "PHI", "Lamar Jackson": "BAL",
    "Jared Goff": "DET", "Jordan Love": "GB", "Trevor Lawrence": "JAX",
    "Geno Smith": "SEA", "Caleb Williams": "CHI", "Drake Maye": "NE",
    "Joe Burrow": "CIN", "Kirk Cousins": "ATL", "Kyler Murray": "ARI",
    "Dak Prescott": "DAL",
}

config = load_config(os.path.join(os.path.dirname(__file__), "..", "config.json"))
email = config.get("fanduel_email") or ""
password = config.get("fanduel_password") or ""
basic = config.get("basic_auth_token") or ""
x_token = config.get("x_auth_token") or ""

if not x_token:
    print("Error: x_auth_token not found", file=sys.stderr)
    sys.exit(1)

import southpaw
fd = southpaw.Fanduel(email, password, basic, x_token)
players = fd.easy_get_contests()[0]['entries'][0]['available_players']

# Map team IDs to NFL abbreviations using known players
team_id_map = {}

for player in players:
    name = f"{player.get('first_name', '')} {player.get('last_name', '')}".strip()
    if name in PLAYER_TEAMS:
        expected_team = PLAYER_TEAMS[name]

        team_data = player.get('team', {})
        if isinstance(team_data, dict):
            team_ref = team_data.get('_members', [])
            if team_ref:
                team_id = team_ref[0]

                if team_id in team_id_map and team_id_map[team_id] != expected_team:
                    print(f"CONFLICT: Team ID {team_id} = {team_id_map[team_id]} vs {expected_team} (from {name})", file=sys.stderr)
                else:
                    team_id_map[team_id] = expected_team
                    print(f"✓ Team ID {team_id:>2} = {expected_team} (from {name})")

print("\n" + "="*60)
print("FINAL MAPPING:\n")
print("NFL_ID_MAP = {")
for team_id in sorted(team_id_map.keys(), key=lambda x: int(x) if x.isdigit() else 999):
    print(f'    "{team_id}": "{team_id_map[team_id]}",')
print("}")
