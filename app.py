import os
import json
import random
import math
import datetime
from typing import Dict, List, Tuple

import pandas as pd
import streamlit as st

try:
    from st_aggrid import (
        AgGrid,
        GridOptionsBuilder,
        GridUpdateMode,
        DataReturnMode,
    )

    AGGRID_AVAILABLE = True
except Exception:
    AGGRID_AVAILABLE = False


# -----------------------------
# Constants and File Locations
# -----------------------------

PLAYER_FILES = {
    "QB": "qb.json",
    "RB": "rb.json",
    "WR": "wr.json",
    "TE": "te.json",
    "DST": "dst.json",
    "FLEX": "flex.json",
    "ALL": "all.json",
}

ROSTER_SLOTS = [
    ("QB", 1),
    ("RB", 2),
    ("WR", 3),
    ("TE", 1),
    ("FLEX", 1),
    ("DST", 1),
]

SALARY_CAP = 60000

CONFIG_FILE = "config.json"


# -----------------------------
# Utilities
# -----------------------------


def load_json(path: str) -> List[Dict]:
    if not os.path.exists(path):
        return []
    with open(path, "r") as f:
        return json.load(f)


def save_json(path: str, data) -> None:
    with open(path, "w") as f:
        json.dump(data, f, indent=2)


def ensure_config() -> Dict:
    default_cfg = {
        "fanduel_email": "",
        "fanduel_password": "",
        "basic_auth_token": "",
    }
    if not os.path.exists(CONFIG_FILE):
        save_json(CONFIG_FILE, default_cfg)
        return default_cfg
    try:
        with open(CONFIG_FILE, "r") as f:
            cfg = json.load(f)
        # Ensure keys exist
        for k in default_cfg:
            if k not in cfg:
                cfg[k] = default_cfg[k]
        return cfg
    except Exception:
        save_json(CONFIG_FILE, default_cfg)
        return default_cfg


def write_config(cfg: Dict) -> None:
    save_json(CONFIG_FILE, cfg)


def players_df_from_files(include_flex: bool = False) -> pd.DataFrame:
    frames = []
    for pos, path in PLAYER_FILES.items():
        if pos in ("FLEX", "ALL"):
            continue
        data = load_json(path)
        if not data:
            continue
        df = pd.DataFrame(data)
        df["position"] = pos
        frames.append(df)
    if not frames:
        return pd.DataFrame(
            columns=["name", "salary", "projection", "multiplier", "team", "position"]
        )
    combined = pd.concat(frames, ignore_index=True)
    if "multiplier" not in combined.columns:
        combined["multiplier"] = 1.0
    if "team" not in combined.columns:
        combined["team"] = ""
    # Drop duplicates across positions by name keeping highest salary row (rare)
    combined = combined.sort_values(
        by=["name", "salary"], ascending=[True, False]
    ).drop_duplicates(subset=["name"], keep="first")
    return combined.reset_index(drop=True)


def save_multipliers_from_df(df: pd.DataFrame) -> None:
    # Persist multiplier back to each per-position file
    by_pos = {
        pos: load_json(PLAYER_FILES[pos]) for pos in ["QB", "RB", "WR", "TE", "DST"]
    }
    # Build quick lookup
    name_to_multiplier = {
        row["name"]: float(row.get("multiplier", 1.0)) for _, row in df.iterrows()
    }
    for pos, rows in by_pos.items():
        changed = False
        for player in rows:
            nm = player.get("name")
            if nm in name_to_multiplier:
                new_val = name_to_multiplier[nm]
                if player.get("multiplier", 1.0) != new_val:
                    player["multiplier"] = new_val
                    changed = True
        if changed:
            save_json(PLAYER_FILES[pos], rows)


def run_projections_subprocess() -> Tuple[bool, str]:
    import subprocess

    try:
        proc = subprocess.run(
            ["python", "projections.py"], capture_output=True, text=True, check=False
        )
        ok = proc.returncode == 0
        return ok, (proc.stdout + "\n" + proc.stderr)
    except Exception as e:
        return False, str(e)


def fetch_player_pool_with_southpaw(x_auth_token: str) -> Tuple[bool, str]:
    try:
        import southpaw  # type: ignore
    except Exception as e:
        return False, f"southpaw not installed: {e}"
    cfg = ensure_config()
    try:
        fd = southpaw.Fanduel(
            cfg.get("fanduel_email", ""),
            cfg.get("fanduel_password", ""),
            cfg.get("basic_auth_token", ""),
            x_auth_token,
        )
        contests = fd.easy_get_contests()
        players = contests[0]["entries"][0]["available_players"]
        files_data = {
            v: []
            for v in [
                "qb.json",
                "rb.json",
                "wr.json",
                "te.json",
                "dst.json",
                "k.json",
                "all.json",
                "flex.json",
            ]
        }
        for p in players:
            data = {
                "name": f"{p.get('first_name', '').strip()} {p.get('last_name', '').strip()}",
                "salary": p.get("salary", 0),
            }
            pos = p.get("position")
            if pos == "QB":
                files_data["qb.json"].append(data)
                files_data["all.json"].append(data)
            elif pos == "RB":
                files_data["rb.json"].append(data)
                files_data["flex.json"].append(data)
                files_data["all.json"].append(data)
            elif pos == "WR":
                files_data["wr.json"].append(data)
                files_data["flex.json"].append(data)
                files_data["all.json"].append(data)
            elif pos == "TE":
                files_data["te.json"].append(data)
                files_data["flex.json"].append(data)
                files_data["all.json"].append(data)
            elif pos == "D":
                files_data["dst.json"].append(data)
                files_data["all.json"].append(data)
            elif pos == "K":
                files_data["k.json"].append(data)
                files_data["all.json"].append(data)
        # Sort and save
        for filename, data_list in files_data.items():
            data_list.sort(key=lambda x: x.get("salary", 0), reverse=True)
            save_json(filename, data_list)
        return True, "Fetched and wrote player pools."
    except Exception as e:
        return False, f"Fetch failed: {e}"


# -----------------------------
# Lineup Optimization (DP based)
# -----------------------------


def knap_sack_dp(
    capacity_units: int,
    players_structure: List[Tuple[List[Dict], int]],
    total_items: int,
) -> Dict:
    # Adapted from optimize.py with clarity improvements
    K = [
        [{"Value": 0.0, "Players": []} for _ in range(capacity_units + 1)]
        for _ in range(total_items + 1)
    ]
    i = 1
    for position_type in players_structure:
        player_list, count_needed = position_type
        for _ in range(count_needed):
            last_position_index = i
            for player in player_list:
                for w in range(capacity_units + 1):
                    if w == 0:
                        K[i][w] = {"Value": 0.0, "Players": []}
                    elif int(player["Salary"]) <= w:
                        without_player = K[i - 1][w]
                        included = False
                        prev = K[last_position_index - 1][w - int(player["Salary"])][
                            "Players"
                        ]
                        for prev_player in prev:
                            if player["Name"] == prev_player["Name"]:
                                included = True
                                break
                        if included:
                            K[i][w] = without_player
                        else:
                            with_player = {
                                "Value": player["Projection"]
                                * player.get("Multiplier", 1.0)
                                * player.get("r_factor", 1.0)
                                + K[last_position_index - 1][w - int(player["Salary"])][
                                    "Value"
                                ],
                                "Players": K[last_position_index - 1][
                                    w - int(player["Salary"])
                                ]["Players"]
                                + [player],
                            }
                            K[i][w] = (
                                with_player
                                if with_player["Value"] > without_player["Value"]
                                else without_player
                            )
                    else:
                        K[i][w] = K[i - 1][w]
            i += 1
    return K[total_items][capacity_units]


def build_players_structure(
    base_df: pd.DataFrame,
    locks: List[str],
    excludes: List[str],
    randomness: Dict[str, float],
) -> Tuple[List[Tuple[List[Dict], int]], int, List[Dict]]:
    # Prepare players for DP, return structure, total item count, and locked players list (as dicts)
    locked_rows = base_df[base_df["name"].isin(locks)] if locks else base_df.iloc[0:0]
    locked_list: List[Dict] = locked_rows.to_dict(orient="records")
    # Position counts baseline
    pos_counts = {pos: cnt for pos, cnt in ROSTER_SLOTS}
    for lp in locked_list:
        pos = lp.get("position")
        if pos in pos_counts and pos_counts[pos] > 0:
            pos_counts[pos] -= 1
    # Exclude locked from candidate pool as well
    pool = base_df[~base_df["name"].isin(set(excludes + locks))].copy()

    # Random factors per position
    def rand_factor(pos: str) -> float:
        r = float(randomness.get(pos, 0.0))
        lo, hi = 1 - r / 100.0, 1 + r / 100.0
        return random.uniform(lo, hi)

    pool["r_factor"] = pool["position"].apply(rand_factor)
    pool["Multiplier"] = pool.get("multiplier", 1.0)
    # Build per-position lists
    players_structure: List[Tuple[List[Dict], int]] = []
    total_items = 0
    for pos, cnt in ROSTER_SLOTS:
        if pos == "FLEX":
            flex_df = base_df[
                (base_df["position"].isin(["RB", "WR", "TE"]))
                & (~base_df["name"].isin(set(excludes + locks)))
            ]
            flex_df = flex_df.copy()
            flex_df["r_factor"] = flex_df["position"].apply(rand_factor)
            flex_df["Multiplier"] = flex_df.get("multiplier", 1.0)
            plist = []
            for _, r in flex_df.iterrows():
                plist.append(
                    {
                        "Name": r["name"],
                        "Position": r["position"],
                        "Team": r.get("team", ""),
                        "Salary": (int(r["salary"]) - 3000) // 100,
                        "Projection": float(r["projection"]),
                        "Multiplier": float(r.get("Multiplier", 1.0)),
                        "r_factor": float(r.get("r_factor", 1.0)),
                    }
                )
            players_structure.append((plist, cnt))
            total_items += cnt
        else:
            sub = pool[pool["position"] == pos]
            plist = []
            for _, r in sub.iterrows():
                plist.append(
                    {
                        "Name": r["name"],
                        "Position": pos,
                        "Team": r.get("team", ""),
                        "Salary": (int(r["salary"]) - 3000) // 100,
                        "Projection": float(r["projection"]),
                        "Multiplier": float(r.get("Multiplier", 1.0)),
                        "r_factor": float(r.get("r_factor", 1.0)),
                    }
                )
            need = max(0, pos_counts.get(pos, 0))
            players_structure.append((plist, need))
            total_items += need
    return players_structure, total_items, locked_list


def compute_lineup_value_and_salary(players: List[Dict]) -> Tuple[float, int]:
    total_proj = 0.0
    total_salary = 0
    for p in players:
        total_proj += (
            p["Projection"] * p.get("Multiplier", 1.0) * p.get("r_factor", 1.0)
        )
        total_salary += (int(p["Salary"]) * 100) + 3000
    return total_proj, total_salary


def enforce_salary(lineup: List[Dict]) -> bool:
    _, total_salary = compute_lineup_value_and_salary(lineup)
    return total_salary <= SALARY_CAP


def generate_lineups(
    base_df: pd.DataFrame,
    locks: List[str],
    excludes: List[str],
    randomness: Dict[str, float],
    count: int,
) -> List[Dict]:
    results: List[Dict] = []
    seen_keys = set()
    attempts = 0
    max_attempts = 25 * max(1, count)
    while len(results) < count and attempts < max_attempts:
        attempts += 1
        # Build structure with fresh randomness
        structure, total_items, locked_list = build_players_structure(
            base_df, locks, excludes, randomness
        )
        # Compute remaining cap after locks
        cap_units = SALARY_CAP - sum(int(lp["salary"]) for lp in locked_list)
        cap_units = max(0, (cap_units - 3000 * len(locked_list)) // 100)
        dp_result = knap_sack_dp(cap_units, structure, total_items)
        lineup = dp_result.get("Players", [])
        # Merge in locks and compute
        merged = []
        for lp in locked_list:
            merged.append(
                {
                    "Name": lp["name"],
                    "Position": lp["position"],
                    "Team": lp.get("team", ""),
                    "Salary": (int(lp["salary"]) - 3000) // 100,
                    "Projection": float(lp["projection"]),
                    "Multiplier": float(lp.get("multiplier", 1.0)),
                    "r_factor": 1.0,
                }
            )
        merged.extend(lineup)
        if len(merged) != sum(cnt for _, cnt in ROSTER_SLOTS):
            continue
        if not enforce_salary(merged):
            continue
        key = tuple(sorted(p["Name"] for p in merged))
        if key in seen_keys:
            continue
        seen_keys.add(key)
        proj, salary = compute_lineup_value_and_salary(merged)
        # Build slot mapping for display
        slot_map: Dict[str, List[Dict]] = {pos: [] for pos, _ in ROSTER_SLOTS}
        for p in merged:
            pos = p["Position"] if p["Position"] in slot_map else "FLEX"
            # Place FLEX-eligible into FLEX if their base pos exceeds count
            slot_map[pos].append(p)
        results.append(
            {
                "players": merged,
                "slots": slot_map,
                "projection": proj,
                "salary": salary,
            }
        )
    return results


# -----------------------------
# Streamlit UI
# -----------------------------

st.set_page_config(page_title="Lineup Builder", layout="wide")

st.title("Fanduel Lineup Builder")
st.caption(
    "Local tool to fetch pools, run projections, edit multipliers, and build lineups."
)

with st.sidebar:
    st.header("Data & Setup")
    cfg = ensure_config()
    with st.expander("Credentials (stored locally in config.json)"):
        email = st.text_input("Email", value=cfg.get("fanduel_email", ""))
        password = st.text_input(
            "Password", value=cfg.get("fanduel_password", ""), type="password"
        )
        basic = st.text_input("Basic Auth Token", value=cfg.get("basic_auth_token", ""))
        if st.button("Save Credentials"):
            cfg["fanduel_email"] = email
            cfg["fanduel_password"] = password
            cfg["basic_auth_token"] = basic
            write_config(cfg)
            st.success("Saved credentials.")

    x_token = st.text_input(
        "X-Auth Token (input here to fetch pools)", value="", type="password"
    )
    if st.button("Fetch Player Pool"):
        ok, msg = fetch_player_pool_with_southpaw(x_token)
        st.toast("Fetch done." if ok else "Fetch failed.")
        st.write(msg)

    if st.button("Run Projections"):
        ok, out = run_projections_subprocess()
        st.toast("Projections complete" if ok else "Projections failed")
        with st.expander("Projections output"):
            st.code(out)

    st.header("Build Settings")
    num_lineups = st.number_input(
        "Number of lineups", min_value=1, max_value=300, value=20, step=1
    )
    # Max players per team removed due to lack of team data
    randomness = {}
    st.subheader("Per-position randomness (%)")
    cols = st.columns(5)
    randomness["QB"] = cols[0].slider("QB", 0, 50, 15)
    randomness["RB"] = cols[1].slider("RB", 0, 50, 15)
    randomness["WR"] = cols[2].slider("WR", 0, 50, 15)
    randomness["TE"] = cols[3].slider("TE", 0, 50, 15)
    randomness["DST"] = cols[4].slider("DST", 0, 50, 25)


st.divider()

players_df = players_df_from_files()

# Session state initialization
if "saved_lineups" not in st.session_state:
    st.session_state["saved_lineups"] = []
if "generated_lineups" not in st.session_state:
    st.session_state["generated_lineups"] = []
if "generated_index" not in st.session_state:
    st.session_state["generated_index"] = 0

tabs = st.tabs(["Players", "Generate", "Lineups"])

# Players Tab
with tabs[0]:
    st.subheader("Player Pool")
    if players_df.empty:
        st.info(
            "No player files found. Fetch pool and run projections from the sidebar."
        )
    else:
        filt_cols = st.columns(2)
        pos_filter = filt_cols[0].multiselect(
            "Positions",
            ["QB", "RB", "WR", "TE", "DST"],
            default=["QB", "RB", "WR", "TE", "DST"],
        )
        max_proj_val = (
            float(players_df["projection"].max()) if not players_df.empty else 50.0
        )
        min_proj = float(
            filt_cols[1].slider(
                "Min projection",
                min_value=0.0,
                max_value=max_proj_val,
                value=0.0,
                step=0.5,
            )
        )
        view = players_df.copy()
        view = view[view["position"].isin(pos_filter)]
        view = view[view["projection"] >= min_proj]
        # Default sort: highest salary first on initial load
        view = view.sort_values(by=["salary", "projection"], ascending=[False, False])
        # Hide team column in the UI
        view = view[["name", "position", "salary", "projection", "multiplier"]]
        st.caption(
            "Type in the table headers to filter instantly. Edit multipliers inline."
        )
        if AGGRID_AVAILABLE:
            gob = GridOptionsBuilder.from_dataframe(view)
            gob.configure_default_column(
                filter=True, floatingFilter=True, sortable=True, resizable=True
            )
            gob.configure_column("multiplier", editable=True, type=["numericColumn"])
            gob.configure_column("projection", editable=False)
            gob.configure_column("salary", type=["numericColumn"])
            grid_options = gob.build()
            grid_response = AgGrid(
                view,
                gridOptions=grid_options,
                update_mode=GridUpdateMode.VALUE_CHANGED,
                data_return_mode=DataReturnMode.AS_INPUT,
                fit_columns_on_grid_load=True,
                height=520,
            )
            edited = (
                pd.DataFrame(grid_response["data"])
                if grid_response and "data" in grid_response
                else view
            )
        else:
            edited = st.data_editor(
                view,
                hide_index=True,
                column_config={
                    "name": st.column_config.TextColumn("Name", width="medium"),
                    "position": st.column_config.TextColumn("Pos", width="small"),
                    "salary": st.column_config.NumberColumn("Salary", step=100),
                    "projection": st.column_config.NumberColumn(
                        "Proj", step=0.1, disabled=True
                    ),
                    "multiplier": st.column_config.NumberColumn(
                        "Mult", step=0.05, min_value=0.0, max_value=3.0
                    ),
                },
                use_container_width=True,
            )
        if st.button("Save Multipliers"):
            save_multipliers_from_df(edited)
            st.success("Multipliers saved to position JSON files.")

# Generate Tab
with tabs[1]:
    st.subheader("Generate Lineups")
    if players_df.empty:
        st.info("No players loaded. Use the sidebar to fetch/run projections.")
    else:
        # Lock/Exclude controls
        all_names = players_df["name"].tolist()
        c1, c2 = st.columns(2)
        locks = c1.multiselect(
            "Lock players (must include)",
            options=all_names,
            default=st.session_state.get("locks", []),
            key="locks",
        )
        excludes = c2.multiselect(
            "Exclude players (never include)",
            options=[n for n in all_names if n not in locks],
            default=st.session_state.get("excludes", []),
            key="excludes",
        )

        # Optional: lineup-style lock helper
        with st.expander("Lock by slot (FanDuel-style)"):
            slot_names = ["QB", "RB", "WR", "TE", "FLEX", "DST"]
            pos_requirements = dict(ROSTER_SLOTS)
            helper_selected = []
            cols = st.columns(3)
            for i, pos in enumerate(slot_names):
                with cols[i // 2]:
                    st.write(f"### {pos}")
                    need = pos_requirements[pos]
                    elig = [pos] if pos != "FLEX" else ["RB", "WR", "TE"]
                    options = players_df[players_df["position"].isin(elig)][
                        "name"
                    ].tolist()
                    for k in range(need):
                        sel = st.selectbox(
                            f"{pos} {k + 1}", [""] + options, key=f"lock_{pos}_{k}"
                        )
                        if sel:
                            helper_selected.append(sel)
            if st.button("Apply locks from lineup"):
                st.session_state["locks"] = sorted(
                    list(set(st.session_state.get("locks", []) + helper_selected))
                )
                st.toast("Locks updated from lineup helper")
                st.rerun()

        # Generate lineups
        if st.button("Generate"):
            results = generate_lineups(
                players_df, locks, excludes, randomness, int(num_lineups)
            )
            if not results:
                st.warning(
                    "No valid lineups generated. Relax constraints or adjust randomness."
                )
            else:
                st.session_state["generated_lineups"] = results
                st.session_state["generated_index"] = 0
                st.success(
                    f"Generated {len(results)} lineups. Use the arrows below to browse and edit."
                )

        # Viewer for generated lineups with navigation and editing
        gen = st.session_state.get("generated_lineups", [])
        if gen:
            nav1, nav2, nav3 = st.columns([1, 2, 1])
            with nav1:
                if st.button("< Prev"):
                    st.session_state["generated_index"] = max(
                        0, st.session_state["generated_index"] - 1
                    )
            with nav3:
                if st.button("Next >"):
                    st.session_state["generated_index"] = min(
                        len(gen) - 1, st.session_state["generated_index"] + 1
                    )
            cur_idx = st.session_state.get("generated_index", 0)
            if cur_idx >= len(gen):
                cur_idx = 0
                st.session_state["generated_index"] = 0
            st.caption(f"Viewing generated lineup {cur_idx + 1} of {len(gen)}")

            lineup = gen[cur_idx]
            st.caption(
                f"Salary: {lineup['salary']} / {SALARY_CAP} | Projection: {round(lineup['projection'], 2)}"
            )
            display_cols = st.columns(3)
            slot_names = ["QB", "RB", "WR", "TE", "FLEX", "DST"]
            pos_requirements = dict(ROSTER_SLOTS)
            current = {pos: [] for pos in slot_names}
            for p in lineup["players"]:
                pos = p["Position"] if p["Position"] in current else "FLEX"
                current[pos].append(p)

            def slot_options(pos: str) -> List[str]:
                elig = [pos] if pos != "FLEX" else ["RB", "WR", "TE"]
                pool = players_df[players_df["position"].isin(elig)]
                return pool["name"].tolist()

            edited_lineup = []
            for i, pos in enumerate(slot_names):
                with display_cols[i // 2]:
                    st.write(f"### {pos}")
                    need = pos_requirements[pos]
                    for k in range(need):
                        cur_name = (
                            current[pos][k]["Name"] if k < len(current[pos]) else None
                        )
                        sel = st.selectbox(
                            f"{pos} {k + 1}",
                            options=slot_options(pos),
                            index=slot_options(pos).index(cur_name)
                            if cur_name in slot_options(pos)
                            else 0,
                            key=f"gen_sb_{pos}_{k}",
                        )
                        row = players_df[players_df["name"] == sel].iloc[0]
                        edited_lineup.append(
                            {
                                "Name": row["name"],
                                "Position": pos if pos != "FLEX" else row["position"],
                                "Team": row.get("team", ""),
                                "Salary": (int(row["salary"]) - 3000) // 100,
                                "Projection": float(row["projection"]),
                                "Multiplier": float(row.get("multiplier", 1.0)),
                                "r_factor": 1.0,
                            }
                        )

            csave, capply = st.columns(2)
            if capply.button("Apply Edits to Generated"):
                if not enforce_salary(edited_lineup):
                    st.error("Edited lineup violates salary cap.")
                else:
                    proj, sal = compute_lineup_value_and_salary(edited_lineup)
                    st.session_state["generated_lineups"][cur_idx] = {
                        "players": edited_lineup,
                        "slots": {},
                        "projection": proj,
                        "salary": sal,
                    }
                    st.toast("Updated current generated lineup")
            if csave.button("Save This Lineup"):
                if not enforce_salary(edited_lineup):
                    st.error("Cannot save: lineup exceeds salary cap.")
                else:
                    proj, sal = compute_lineup_value_and_salary(edited_lineup)
                    st.session_state["saved_lineups"].append(
                        {
                            "players": edited_lineup,
                            "slots": {},
                            "projection": proj,
                            "salary": sal,
                        }
                    )
                    st.success("Saved lineup to Lineups tab")

# Lineups Tab
with tabs[2]:
    st.subheader("Lineups")
    lineups = st.session_state.get("saved_lineups", [])
    if not lineups:
        st.info("No lineups yet. Generate some in the previous tab.")
    else:
        idx = st.number_input(
            "Select lineup #", min_value=1, max_value=len(lineups), value=1
        )
        lineup = lineups[int(idx) - 1]
        st.caption(
            f"Salary: {lineup['salary']} / {SALARY_CAP} | Projection: {round(lineup['projection'], 2)}"
        )
        # Show editable slots
        display_cols = st.columns(3)
        slot_names = ["QB", "RB", "WR", "TE", "FLEX", "DST"]
        pos_requirements = dict(ROSTER_SLOTS)
        current = {pos: [] for pos in slot_names}
        for p in lineup["players"]:
            pos = p["Position"] if p["Position"] in current else "FLEX"
            current[pos].append(p)

        # Helper to get options for a slot
        def slot_options(pos: str) -> List[str]:
            elig = [pos] if pos != "FLEX" else ["RB", "WR", "TE"]
            pool = players_df[players_df["position"].isin(elig)]
            return pool["name"].tolist()

        # Render per slot groups
        edited_lineup = []
        for i, pos in enumerate(slot_names):
            with display_cols[i // 2]:
                st.write(f"### {pos}")
                need = pos_requirements[pos]
                for k in range(need):
                    cur_name = (
                        current[pos][k]["Name"] if k < len(current[pos]) else None
                    )
                    sel = st.selectbox(
                        f"{pos} {k + 1}",
                        options=slot_options(pos),
                        index=slot_options(pos).index(cur_name)
                        if cur_name in slot_options(pos)
                        else 0,
                        key=f"sb_{pos}_{k}",
                    )
                    # Map back to player dict
                    row = players_df[players_df["name"] == sel].iloc[0]
                    edited_lineup.append(
                        {
                            "Name": row["name"],
                            "Position": pos if pos != "FLEX" else row["position"],
                            "Team": row.get("team", ""),
                            "Salary": (int(row["salary"]) - 3000) // 100,
                            "Projection": float(row["projection"]),
                            "Multiplier": float(row.get("multiplier", 1.0)),
                            "r_factor": 1.0,
                        }
                    )

        # Validate and optionally save edited lineup back into session state
        if st.button("Apply Edits"):
            if not enforce_salary(edited_lineup):
                st.error("Edited lineup violates salary cap or team limit.")
            else:
                proj, sal = compute_lineup_value_and_salary(edited_lineup)
                st.session_state["lineups"][int(idx) - 1] = {
                    "players": edited_lineup,
                    "slots": {},
                    "projection": proj,
                    "salary": sal,
                }
                st.success("Lineup updated.")

        # Table view and CSV export
        def lineup_to_df(record: Dict) -> pd.DataFrame:
            rows = []
            for p in record["players"]:
                rows.append(
                    {
                        "Name": p["Name"],
                        "Pos": p["Position"],
                        "Salary": (int(p["Salary"]) * 100) + 3000,
                        "Projection": round(
                            p["Projection"] * p.get("Multiplier", 1.0), 3
                        ),
                    }
                )
            return pd.DataFrame(rows)

        df_lineup = lineup_to_df(lineup)
        st.dataframe(df_lineup, hide_index=True, use_container_width=True)

        # Export all lineups
        if st.button("Export all lineups as CSV"):
            # Build CSV where each lineup is one row with slots and total salary/proj
            out_rows = []
            for i, rec in enumerate(st.session_state.get("lineups", []), start=1):
                row = {
                    "Lineup": i,
                    "Salary": rec["salary"],
                    "Projection": round(rec["projection"], 3),
                }
                # Fill slots
                names_by_pos: Dict[str, List[str]] = {
                    pos: [] for pos, _ in ROSTER_SLOTS
                }
                for p in rec["players"]:
                    pos = p["Position"]
                    if pos not in names_by_pos:
                        pos = "FLEX"
                    names_by_pos[pos].append(p["Name"])
                for pos, cnt in ROSTER_SLOTS:
                    for k in range(cnt):
                        col = f"{pos}{k + 1}"
                        row[col] = (
                            names_by_pos[pos][k] if k < len(names_by_pos[pos]) else ""
                        )
                out_rows.append(row)
            export_df = pd.DataFrame(out_rows)
            csv_bytes = export_df.to_csv(index=False).encode("utf-8")
            st.download_button(
                "Download CSV",
                data=csv_bytes,
                file_name=f"lineups_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}.csv",
                mime="text/csv",
            )
