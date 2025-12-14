#!/usr/bin/env python3
import os
import json
import sys
from datetime import datetime, timezone


def load_config(path: str) -> dict:
    try:
        with open(path, "r") as f:
            return json.load(f)
    except Exception:
        return {}


NFL_ABBR_MAP = {
    # NFC
    "Arizona Cardinals": "ARI",
    "Atlanta Falcons": "ATL",
    "Carolina Panthers": "CAR",
    "Chicago Bears": "CHI",
    "Dallas Cowboys": "DAL",
    "Detroit Lions": "DET",
    "Green Bay Packers": "GB",
    "Los Angeles Rams": "LAR",
    "Minnesota Vikings": "MIN",
    "New Orleans Saints": "NO",
    "New York Giants": "NYG",
    "Philadelphia Eagles": "PHI",
    "San Francisco 49ers": "SF",
    "Seattle Seahawks": "SEA",
    "Tampa Bay Buccaneers": "TB",
    "Washington Commanders": "WSH",
    # AFC
    "Baltimore Ravens": "BAL",
    "Buffalo Bills": "BUF",
    "Cincinnati Bengals": "CIN",
    "Cleveland Browns": "CLE",
    "Denver Broncos": "DEN",
    "Houston Texans": "HOU",
    "Indianapolis Colts": "IND",
    "Jacksonville Jaguars": "JAX",
    "Kansas City Chiefs": "KC",
    "Las Vegas Raiders": "LV",
    "Los Angeles Chargers": "LAC",
    "Miami Dolphins": "MIA",
    "New England Patriots": "NE",
    "New York Jets": "NYJ",
    "Pittsburgh Steelers": "PIT",
    "Tennessee Titans": "TEN",
}


def team_abbr_from_obj(team_obj: dict) -> str | None:
    # Attempt common keys used in southpaw payloads
    for k in ("abbreviation", "abbr", "short_name", "shortName"):
        v = team_obj.get(k)
        if isinstance(v, str) and len(v) in (2, 3):
            return v
    name = (
        team_obj.get("name")
        or team_obj.get("display_name")
        or team_obj.get("displayName")
    )
    if isinstance(name, str):
        return NFL_ABBR_MAP.get(name)
    # Sometimes nested
    org = team_obj.get("organization") or {}
    if isinstance(org, dict):
        nm = org.get("name")
        if isinstance(nm, str):
            return NFL_ABBR_MAP.get(nm)
    return None


def to_iso_z(dt_str: str) -> str:
    # southpaw passes ISO8601; ensure Z suffix
    try:
        dt = datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    except Exception:
        return dt_str


def main() -> int:
    # Load credentials from config.json
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    config_path = os.path.join(root, "config.json")
    config = load_config(config_path)

    email = config.get("fanduel_email") or "emdeutsch@wisc.edu"
    password = config.get("fanduel_password") or "Sw55tn5ss"
    basic = config.get("basic_auth_token") or "Basic ZWFmNzdmMTI3ZWEwMDNkNGUyNzVhM2VkMDdkNmY1Mjc6"
    x_token = config.get("x_auth_token") or ""

    if not x_token:
        print("Error: x_auth_token not found in config.json", file=sys.stderr)
        print("Please update config.json with your FanDuel authentication token", file=sys.stderr)
        return 2
    try:
        import southpaw  # type: ignore
    except Exception as e:
        print(f"southpaw not installed: {e}", file=sys.stderr)
        return 3

    try:
        fd = southpaw.Fanduel(email, password, basic, x_token)
        fixtures = fd.get_fixtures()

        # NFL team ID mappings - VERIFIED with 2025 rosters via web search
        # Note: FanDuel may use multiple IDs per team (different positions)
        NFL_ID_MAP = {
            "1": "NYJ",   # New York Jets
            "3": "NE",    # New England Patriots
            "5": "PIT",   # Pittsburgh Steelers (Aaron Rodgers - 2025)
            "6": "BAL",   # Baltimore Ravens
            "7": "CLE",   # Cleveland Browns
            "8": "CIN",   # Cincinnati Bengals
            "9": "TEN",   # Tennessee Titans
            "10": "IND",  # Indianapolis Colts (Daniel Jones - 2025)
            "12": "JAX",  # Jacksonville Jaguars
            "15": "LV",   # Las Vegas Raiders (Geno Smith - 2025)
            "16": "KC",   # Kansas City Chiefs
            "17": "NYG",  # New York Giants (Jameis Winston - 2025)
            "18": "DAL",  # Dallas Cowboys
            "19": "PHI",  # Philadelphia Eagles
            "21": "MIN",  # Minnesota Vikings
            "22": "CHI",  # Chicago Bears
            "23": "GB",   # Green Bay Packers
            "24": "DET",  # Detroit Lions
            "27": "ATL",  # Atlanta Falcons
            "28": "NO",   # New Orleans Saints
            "29": "ARI",  # Arizona Cardinals
            "31": "SEA",  # Seattle Seahawks (Sam Darnold - 2025)
        }

    except Exception as e:
        print(f"southpaw error: {e}", file=sys.stderr)
        return 4

    # Build team map
    team_map: dict[str, dict] = {}
    matchups: list[dict] = []
    for fx in fixtures:
        # southpaw Fixture has attributes assigned directly
        home = getattr(fx, "home_team", {}) or {}
        away = getattr(fx, "away_team", {}) or {}

        # Extract team IDs from the structure
        home_id = None
        away_id = None
        if isinstance(home, dict) and "team" in home:
            home_team_ref = home["team"]
            if isinstance(home_team_ref, dict) and "_members" in home_team_ref:
                home_id = (
                    home_team_ref["_members"][0] if home_team_ref["_members"] else None
                )
        if isinstance(away, dict) and "team" in away:
            away_team_ref = away["team"]
            if isinstance(away_team_ref, dict) and "_members" in away_team_ref:
                away_id = (
                    away_team_ref["_members"][0] if away_team_ref["_members"] else None
                )

        # Map IDs to abbreviations
        home_abbr = NFL_ID_MAP.get(home_id, home_id)
        away_abbr = NFL_ID_MAP.get(away_id, away_id)

        kickoff = to_iso_z(getattr(fx, "start_date", ""))
        if isinstance(home_abbr, str) and isinstance(away_abbr, str):
            matchups.append(
                {
                    "home": home_abbr,
                    "away": away_abbr,
                    "kickoff": kickoff,
                }
            )
            team_map[home_abbr] = {
                "opp": away_abbr,
                "homeAway": "home",
                "kickoff": kickoff,
            }
            team_map[away_abbr] = {
                "opp": home_abbr,
                "homeAway": "away",
                "kickoff": kickoff,
            }

    out = {
        "generatedAt": datetime.utcnow().isoformat() + "Z",
        "matchups": matchups,
        "teamMap": team_map,
    }

    # Write to ui/public/matchups.json
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    public_dir = os.path.join(root, "ui", "public")
    os.makedirs(public_dir, exist_ok=True)
    out_path = os.path.join(public_dir, "matchups.json")
    with open(out_path, "w") as f:
        json.dump(out, f, indent=2)
    print(out_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
