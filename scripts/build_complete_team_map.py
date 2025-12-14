#!/usr/bin/env python3
"""
Build complete team ID mapping by analyzing ALL players and finding consensus.
"""
import os
import json
import sys
from collections import defaultdict, Counter

def load_config(path: str) -> dict:
    try:
        with open(path, "r") as f:
            return json.load(f)
    except Exception:
        return {}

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

        # Group all players by team ID
        team_id_to_players = defaultdict(list)

        for player in players:
            first = player.get('first_name', '')
            last = player.get('last_name', '')
            full_name = f"{first} {last}".strip()
            pos = player.get('position', '?')

            team_data = player.get('team', {})
            if isinstance(team_data, dict):
                team_ref = team_data.get('_members', [])
                if team_ref:
                    team_id = team_ref[0]
                    team_id_to_players[team_id].append({
                        'name': full_name,
                        'pos': pos,
                        'salary': player.get('salary', 0)
                    })

        print(f"Found {len(team_id_to_players)} unique team IDs\n")

        # For each team ID, show top players by salary (stars)
        print("="* 80)
        for team_id in sorted(team_id_to_players.keys(), key=lambda x: int(x) if x.isdigit() else 999):
            players_list = team_id_to_players[team_id]
            # Sort by salary descending
            players_list.sort(key=lambda p: p['salary'], reverse=True)

            print(f"\nTeam ID {team_id:>2} ({len(players_list):>2} players):")
            # Show top 5 highest paid players (usually the stars)
            for p in players_list[:5]:
                print(f"  ${p['salary']:>5} - {p['name']:<25} ({p['pos']})")

        print("\n" + "="* 80)
        print("\nBased on the star players above, manually determine the team abbreviations.")
        print("Then update the NFL_ID_MAP in fetch_matchups.py")

        return 0

    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        return 4

if __name__ == "__main__":
    sys.exit(main())
