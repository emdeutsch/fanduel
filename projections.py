import pandas as pd
import requests
from bs4 import BeautifulSoup
from io import StringIO
import logging


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


# Get projections from FantasyPros
def get_projections(url):
    logging.info(f"Fetching projections page: {url}")
    response = requests.get(url, timeout=30)
    response.raise_for_status()
    soup = BeautifulSoup(response.content, "html.parser")
    table = soup.find("table")
    # Wrap literal HTML in StringIO to avoid pandas deprecation warning
    df = pd.read_html(StringIO(str(table)))[0]
    logging.info(f"Fetched {url} | rows: {len(df)}")
    return df


def extract_name(full_name):
    # Split the name by spaces
    name_parts = full_name.strip().split()
    # Check if the last part is a team abbreviation (assuming it's uppercase and 2-3 characters long)
    if len(name_parts) > 1 and name_parts[-1].isupper() and len(name_parts[-1]) <= 3:
        # Remove the team abbreviation
        name_parts = name_parts[:-1]

    if len(name_parts) > 1 and (
        name_parts[-1] == "II"
        or name_parts[-1] == "III"
        or name_parts[-1] == "Jr."
        or name_parts[-1] == "Sr."
    ):
        # Remove this part of the name
        name_parts = name_parts[:-1]

    # Join the remaining parts to form the actual player name
    return " ".join(name_parts)


def extract_team(full_name):
    name_parts = full_name.strip().split()
    if (
        len(name_parts) > 1
        and name_parts[-1].isupper()
        and 2 <= len(name_parts[-1]) <= 4
    ):
        return name_parts[-1]
    return ""


def add_projections(url, projections):
    players = pd.read_json(url)
    # Ensure float dtype to avoid incompatible dtype warning when assigning floats
    players["projection"] = 0.0
    if "team" not in players.columns:
        players["team"] = ""
    projections_df = pd.DataFrame(projections, columns=["name", "projection"])

    # Create a new column in projections_df for the cleaned names
    projections_df["cleaned_name"] = projections_df["name"].apply(extract_name)

    # For each player in players DataFrame, search for a matching cleaned name in the projections DataFrame
    matches = 0
    unmatched_names = []
    for index, row in players.iterrows():
        cleaned_player_name = extract_name(row["name"])
        matching_row = projections_df[
            projections_df["cleaned_name"].str.lower() == cleaned_player_name.lower()
        ]
        if not matching_row.empty:
            # Set the projection value in players DataFrame
            players.at[index, "projection"] = float(matching_row.iloc[0]["projection"])
            # PRESERVE FanDuel's team data - do NOT overwrite from FantasyPros
            # (FanDuel has the correct current teams, FantasyPros may be outdated)
            matches += 1
        else:
            unmatched_names.append(row["name"])

    # Remove rows where projection is less than or equal to 0
    before_filter = len(players)
    players = players[players["projection"] > 0].reset_index(drop=True)
    written = len(players)
    dropped = before_filter - written
    players.to_json(url, orient="records")

    logging.info(
        f"Wrote projections -> file={url} total={before_filter} matched={matches} "
        f"dropped_no_projection={dropped} written={written} src_rows={len(projections_df)}"
    )
    if unmatched_names:
        logging.debug(f"First 5 unmatched in {url}: {unmatched_names[:5]}")
    return {
        "file": url,
        "total": before_filter,
        "matched": matches,
        "written": written,
        "dropped": dropped,
        "src_rows": len(projections_df),
    }


# URLs for different positions
urls = {
    "QB": "http://www.fantasypros.com/nfl/projections/qb.php",
    "RB": "http://www.fantasypros.com/nfl/projections/rb.php",
    "WR": "http://www.fantasypros.com/nfl/projections/wr.php",
    "TE": "http://www.fantasypros.com/nfl/projections/te.php",
    "DST": "http://www.fantasypros.com/nfl/projections/dst.php",
    "K": "http://www.fantasypros.com/nfl/projections/k.php",
}


flex_projections = []
all_projections = []

for position, url in urls.items():
    logging.info(f"Processing position={position}")
    projections = []
    df = get_projections(url)
    logging.info(f"{position}: source rows={len(df)}")
    count = 0
    if position != "DST" and position != "K":
        for player in df["Unnamed: 0_level_0"]["Player"]:
            projection = 0
            if position == "QB":
                passing_stats = df["PASSING"]
                rushing_stats = df["RUSHING"]
                misc_stats = df["MISC"]
                projection += passing_stats["YDS"][count] / 25
                projection += passing_stats["TDS"][count] * 4
                projection -= passing_stats["INTS"][count]
                projection += rushing_stats["YDS"][count] / 10
                projection += rushing_stats["TDS"][count] * 6
                projection -= misc_stats["FL"][count] * 2
                projections.append([player, projection])
                all_projections.append([player, projection])
            if position == "RB" or position == "WR":
                rushing_stats = df["RUSHING"]
                receiving_stats = df["RECEIVING"]
                misc_stats = df["MISC"]
                projection += rushing_stats["YDS"][count] / 10
                projection += rushing_stats["TDS"][count] * 6
                projection += receiving_stats["REC"][count] / 2
                projection += receiving_stats["YDS"][count] / 10
                projection += receiving_stats["TDS"][count] * 6
                projection -= misc_stats["FL"][count] * 2
                projections.append([player, projection])
                flex_projections.append([player, projection])
                all_projections.append([player, projection])
            if position == "TE":
                receiving_stats = df["RECEIVING"]
                misc_stats = df["MISC"]
                projection += receiving_stats["REC"][count] / 2
                projection += receiving_stats["YDS"][count] / 10
                projection += receiving_stats["TDS"][count] * 6
                projection -= misc_stats["FL"][count] * 2
                projections.append([player, projection])
                flex_projections.append([player, projection])
                all_projections.append([player, projection])
            count += 1
    elif position == "DST":
        for defense in df["Player"]:
            projection = 0
            projection += df["SACK"][count]
            projection += df["INT"][count] * 2
            projection += df["FR"][count] * 2
            projection += df["TD"][count] * 6
            projection += df["SAFETY"][count] * 2
            points_against = df["PA"][count]
            if points_against < 1:
                projection += 10
            elif points_against < 7:
                projection += 7
            elif points_against < 14:
                projection += 4
            elif points_against < 21:
                projection += 1
            elif points_against < 28:
                projection += 0
            elif points_against < 35:
                projection -= 1
            else:
                projection -= 4
            projections.append([defense, projection])
            all_projections.append([defense, projection])
            count += 1
    else:
        for kicker in df["Player"]:
            projection = 0
            projection += df["FG"][count] * 3.5
            projection += df["XPT"][count]
            projections.append([kicker, projection])
            all_projections.append([kicker, projection])
            count += 1
    logging.info(f"{position}: computed projections rows={len(projections)}")
    pos_stats = add_projections("./" + position.lower() + ".json", projections)
    logging.info(f"{position}: write summary {pos_stats}")
flex_stats = add_projections("./flex.json", flex_projections)
logging.info(f"FLEX: write summary {flex_stats}")
all_stats = add_projections("./all.json", all_projections)
logging.info(f"ALL: write summary {all_stats}")
