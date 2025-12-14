import southpaw
import json
import sys
import os

# Load credentials from config.json
def load_config(path: str) -> dict:
    try:
        with open(path, "r") as f:
            return json.load(f)
    except Exception as e:
        print(f"Error loading config: {e}", file=sys.stderr)
        return {}

config_path = os.path.join(os.path.dirname(__file__), "config.json")
config = load_config(config_path)

basic_auth_token = config.get("basic_auth_token") or 'Basic ZWFmNzdmMTI3ZWEwMDNkNGUyNzVhM2VkMDdkNmY1Mjc6'
x_auth_token = config.get("x_auth_token") or ''
fanduel_email = config.get("fanduel_email") or ''
fanduel_password = config.get("fanduel_password") or ''

if not x_auth_token:
    print("Error: x_auth_token not found in config.json", file=sys.stderr)
    print("Please update config.json with your FanDuel authentication token", file=sys.stderr)
    sys.exit(1)

print(f"Connecting to FanDuel with email: {fanduel_email}")
fd = southpaw.Fanduel(fanduel_email, fanduel_password,
                      basic_auth_token, x_auth_token)

# NFL team ID mappings - VERIFIED with 2025 rosters via web search
# Note: FanDuel may use multiple IDs per team (different positions)
NFL_ID_MAP = {
    "1": "NYJ",   # New York Jets (Breece Hall)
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
    "21": "MIN",  # Minnesota Vikings (Justin Jefferson)
    "22": "CHI",  # Chicago Bears
    "23": "GB",   # Green Bay Packers
    "24": "DET",  # Detroit Lions
    "27": "ATL",  # Atlanta Falcons
    "28": "NO",   # New Orleans Saints
    "29": "ARI",  # Arizona Cardinals
    "31": "SEA",  # Seattle Seahawks (Sam Darnold - 2025)
}

files_data = {
    "qb.json": [],
    "rb.json": [],
    "wr.json": [],
    "te.json": [],
    "dst.json": [],
    "k.json": [],
    "all.json": [],
    "flex.json": []
}

players = fd.easy_get_contests()[0]['entries'][0]['available_players']

# Populate files_data based on player position
for player in players:
    # Extract team abbreviation from FanDuel data
    team_abbr = ""
    team_data = player.get('team', {})
    if isinstance(team_data, dict):
        team_ref = team_data.get('_members', [])
        if team_ref:
            team_id = team_ref[0]
            team_abbr = NFL_ID_MAP.get(team_id, "")

    data = {
        "name": player["first_name"] + " " + player["last_name"],
        "salary": player["salary"],
        "team": team_abbr
    }

    if player["position"] == "QB":
        files_data["qb.json"].append(data)
        files_data["all.json"].append(data)
    elif player["position"] == "RB":
        files_data["rb.json"].append(data)
        files_data["flex.json"].append(data)
        files_data["all.json"].append(data)
    elif player["position"] == "WR":
        files_data["wr.json"].append(data)
        files_data["flex.json"].append(data)
        files_data["all.json"].append(data)
    elif player["position"] == "TE":
        files_data["te.json"].append(data)
        files_data["flex.json"].append(data)
        files_data["all.json"].append(data)
    elif player["position"] == "D":
        files_data["dst.json"].append(data)
        files_data["all.json"].append(data)
    elif player["position"] == "K":
        files_data["k.json"].append(data)
        files_data["all.json"].append(data)

# Sort each list in files_data based on salary
for filename, data_list in files_data.items():
    files_data[filename] = sorted(
        data_list, key=lambda x: x["salary"], reverse=True)

# Write each list to its respective file
for filename, data_list in files_data.items():
    with open(filename, "w") as file:
        json.dump(data_list, file, indent=4)
