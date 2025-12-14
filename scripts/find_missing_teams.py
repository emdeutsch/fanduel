#!/usr/bin/env python3
import os, json, sys

def load_config(path):
    try:
        with open(path, "r") as f:
            return json.load(f)
    except:
        return {}

config = load_config(os.path.join(os.path.dirname(__file__), "..", "config.json"))
email = config.get("fanduel_email") or ""
password = config.get("fanduel_password") or ""
basic = config.get("basic_auth_token") or ""
x_token = config.get("x_auth_token") or ""

if not x_token:
    sys.exit(1)

import southpaw
fd = southpaw.Fanduel(email, password, basic, x_token)
players = fd.easy_get_contests()[0]['entries'][0]['available_players']

# Find players with team IDs 1, 7, 9, etc.
target_ids = ["1", "7", "9", "17", "20", "21", "28"]

for team_id in target_ids:
    print(f"\nTeam ID {team_id}:")
    found = []
    for player in players:
        team_data = player.get('team', {})
        if isinstance(team_data, dict):
            team_ref = team_data.get('_members', [])
            if team_ref and team_ref[0] == team_id:
                name = f"{player.get('first_name', '')} {player.get('last_name', '')}".strip()
                pos = player.get('position', '?')
                sal = player.get('salary', 0)
                found.append((sal, name, pos))
    found.sort(reverse=True)
    for sal, name, pos in found[:5]:
        print(f"  ${sal:>5} - {name:<25} ({pos})")
