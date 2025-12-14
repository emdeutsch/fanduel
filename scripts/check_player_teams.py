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
    print("Error: x_auth_token not found", file=sys.stderr)
    sys.exit(1)

import southpaw
fd = southpaw.Fanduel(email, password, basic, x_token)
players = fd.easy_get_contests()[0]['entries'][0]['available_players']

# Check specific players
check_names = ["Daniel Jones", "Aaron Rodgers", "Sam Darnold", "Geno Smith", "Jameis Winston"]

for player in players:
    name = f"{player.get('first_name', '')} {player.get('last_name', '')}".strip()
    if name in check_names:
        team_data = player.get('team', {})
        team_id = None
        if isinstance(team_data, dict):
            team_ref = team_data.get('_members', [])
            if team_ref:
                team_id = team_ref[0]
        print(f"{name:<20} Team ID: {team_id}")
