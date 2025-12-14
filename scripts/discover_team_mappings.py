#!/usr/bin/env python3
"""
Discover the correct FanDuel team ID to NFL abbreviation mappings.
This script fetches data from FanDuel and shows what team IDs map to which teams.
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

def main() -> int:
    # Load credentials from config.json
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

        print("\n=== Fetching Fixtures (Matchups) ===\n")
        fixtures = fd.get_fixtures()

        print(f"Found {len(fixtures)} fixtures\n")

        team_mappings = {}

        for i, fx in enumerate(fixtures):
            print(f"\n--- Fixture {i+1} ---")
            print(f"Start date: {getattr(fx, 'start_date', 'N/A')}")

            home = getattr(fx, "home_team", {}) or {}
            away = getattr(fx, "away_team", {}) or {}

            print(f"\nHome team data: {json.dumps(home, indent=2, default=str)}")
            print(f"\nAway team data: {json.dumps(away, indent=2, default=str)}")

            # Extract team IDs
            if isinstance(home, dict) and "team" in home:
                home_team_ref = home["team"]
                if isinstance(home_team_ref, dict) and "_members" in home_team_ref:
                    home_id = home_team_ref["_members"][0] if home_team_ref["_members"] else None
                    if home_id:
                        team_mappings[home_id] = home
                        print(f"Home team ID: {home_id}")

            if isinstance(away, dict) and "team" in away:
                away_team_ref = away["team"]
                if isinstance(away_team_ref, dict) and "_members" in away_team_ref:
                    away_id = away_team_ref["_members"][0] if away_team_ref["_members"] else None
                    if away_id:
                        team_mappings[away_id] = away
                        print(f"Away team ID: {away_id}")

        print("\n\n=== Fetching Player Pool ===\n")
        contests = fd.easy_get_contests()
        if contests and len(contests) > 0:
            players = contests[0]['entries'][0]['available_players']
            print(f"Found {len(players)} players\n")

            # First, show structure of a sample player
            if players:
                print("Sample player structure:")
                sample = players[0]
                print(json.dumps(sample, indent=2, default=str))
                print("\n")

            # Analyze which teams appear in player data
            team_abbr_to_players = defaultdict(list)

            for player in players:
                # Players likely have a simple 'team' field with abbreviation
                team = player.get('team', 'UNKNOWN')
                name = f"{player.get('first_name', '')} {player.get('last_name', '')}"
                pos = player.get('position', 'UNKNOWN')

                # Convert team to string if it's not
                if isinstance(team, dict):
                    team = team.get('abbreviation', 'UNKNOWN')

                team_abbr_to_players[str(team)].append(f"{name} ({pos})")

            print("\n\nTeam abbreviations with sample players:")
            for team_abbr in sorted(team_abbr_to_players.keys()):
                print(f"\n{team_abbr}:")
                for p in team_abbr_to_players[team_abbr][:5]:  # Show first 5 players per team
                    print(f"  - {p}")

        print("\n\n=== SUMMARY: Team ID Mappings ===\n")
        print("Based on fixture data, here are the team IDs found:")
        print(f"Total unique team IDs: {len(team_mappings)}")

        for team_id in sorted(team_mappings.keys(), key=lambda x: int(x) if x.isdigit() else 999):
            print(f"ID {team_id}: {json.dumps(team_mappings[team_id], default=str)}")

        return 0

    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        return 3

if __name__ == "__main__":
    sys.exit(main())
