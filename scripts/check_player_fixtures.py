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
fixtures = fd.get_fixtures()

# Build fixture map
fixture_map = {}
for fx in fixtures:
    fixture_data = fx.__dict__ if hasattr(fx, '__dict__') else fx
    fixture_id = getattr(fx, 'id', None)
    home = getattr(fx, "home_team", {}) or {}
    away = getattr(fx, "away_team", {}) or {}

    home_id = None
    away_id = None
    if isinstance(home, dict) and "team" in home:
        home_team_ref = home["team"]
        if isinstance(home_team_ref, dict) and "_members" in home_team_ref:
            home_id = home_team_ref["_members"][0] if home_team_ref["_members"] else None
    if isinstance(away, dict) and "team" in away:
        away_team_ref = away["team"]
        if isinstance(away_team_ref, dict) and "_members" in away_team_ref:
            away_id = away_team_ref["_members"][0] if away_team_ref["_members"] else None

    if fixture_id:
        fixture_map[fixture_id] = {'home': home_id, 'away': away_id}

# Check specific players
check_names = ["Daniel Jones", "Aaron Rodgers", "Sam Darnold"]

for player in players:
    name = f"{player.get('first_name', '')} {player.get('last_name', '')}".strip()
    if name in check_names:
        # Get player's team ID
        team_data = player.get('team', {})
        player_team_id = None
        if isinstance(team_data, dict):
            team_ref = team_data.get('_members', [])
            if team_ref:
                player_team_id = team_ref[0]

        # Get player's fixture ID
        fixture_data = player.get('fixture', {})
        fixture_id = None
        if isinstance(fixture_data, dict):
            fixture_ref = fixture_data.get('_members', [])
            if fixture_ref:
                fixture_id = fixture_ref[0]

        fixture_teams = fixture_map.get(fixture_id, {})
        print(f"{name:<20} Player Team ID: {player_team_id:<3} | Fixture: {fixture_id} | Fixture Teams: home={fixture_teams.get('home')}, away={fixture_teams.get('away')}")
