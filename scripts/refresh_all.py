#!/usr/bin/env python3
"""
Complete data refresh pipeline for FanDuel lineup builder.
This script clears old data and runs the complete pipeline from scratch.
"""
import os
import sys
import subprocess
import json
from pathlib import Path

def log(msg: str):
    """Print timestamped log message."""
    from datetime import datetime
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{timestamp}] {msg}", flush=True)

def main() -> int:
    # Get project root directory
    script_dir = Path(__file__).parent
    project_root = script_dir.parent

    log("=" * 60)
    log("Starting complete data refresh pipeline")
    log("=" * 60)

    # Step 1: Clear old data files
    log("Step 1: Clearing old data files...")
    data_files = [
        "qb.json", "rb.json", "wr.json", "te.json", "dst.json", "k.json",
        "flex.json", "all.json"
    ]

    for filename in data_files:
        filepath = project_root / filename
        if filepath.exists():
            try:
                filepath.unlink()
                log(f"  ✓ Deleted {filename}")
            except Exception as e:
                log(f"  ⚠ Failed to delete {filename}: {e}")
        else:
            log(f"  - {filename} (not found, skipping)")

    # Step 2: Run setup.py to fetch players from FanDuel
    log("\nStep 2: Fetching players from FanDuel (setup.py)...")
    setup_script = project_root / "setup.py"
    try:
        result = subprocess.run(
            [sys.executable, str(setup_script)],
            cwd=str(project_root),
            capture_output=True,
            text=True,
            timeout=60
        )
        if result.returncode == 0:
            log(f"  ✓ Successfully fetched players")
            if result.stdout:
                log(f"  Output: {result.stdout.strip()}")
        else:
            log(f"  ✗ Failed to fetch players (exit code {result.returncode})")
            if result.stderr:
                log(f"  Error: {result.stderr.strip()}")
            return 1
    except subprocess.TimeoutExpired:
        log(f"  ✗ Timeout waiting for setup.py")
        return 1
    except Exception as e:
        log(f"  ✗ Error running setup.py: {e}")
        return 1

    # Step 3: Fetch matchups from FanDuel
    log("\nStep 3: Fetching matchups from FanDuel...")
    matchups_script = script_dir / "fetch_matchups.py"
    try:
        result = subprocess.run(
            [sys.executable, str(matchups_script)],
            cwd=str(project_root),
            capture_output=True,
            text=True,
            timeout=30
        )
        if result.returncode == 0:
            log(f"  ✓ Successfully fetched matchups")
            if result.stdout:
                log(f"  Output: {result.stdout.strip()}")
        else:
            log(f"  ⚠ Matchups fetch failed (exit code {result.returncode})")
            if result.stderr:
                log(f"  Error: {result.stderr.strip()}")
            # Don't fail the whole pipeline, continue
    except subprocess.TimeoutExpired:
        log(f"  ⚠ Timeout waiting for fetch_matchups.py")
    except Exception as e:
        log(f"  ⚠ Error running fetch_matchups.py: {e}")

    # Step 4: Run ETL stats
    log("\nStep 4: Running ETL stats...")
    etl_script = script_dir / "etl_stats.py"
    if etl_script.exists():
        try:
            result = subprocess.run(
                [sys.executable, str(etl_script)],
                cwd=str(project_root),
                capture_output=True,
                text=True,
                timeout=60
            )
            if result.returncode == 0:
                log(f"  ✓ Successfully ran ETL stats")
                if result.stdout:
                    log(f"  Output: {result.stdout.strip()}")
            else:
                log(f"  ⚠ ETL stats failed (exit code {result.returncode})")
                if result.stderr:
                    log(f"  Error: {result.stderr.strip()}")
        except subprocess.TimeoutExpired:
            log(f"  ⚠ Timeout waiting for etl_stats.py")
        except Exception as e:
            log(f"  ⚠ Error running etl_stats.py: {e}")
    else:
        log(f"  - etl_stats.py not found, skipping")

    # Step 5: Run projections
    log("\nStep 5: Running projections...")
    projections_script = project_root / "projections.py"
    try:
        result = subprocess.run(
            [sys.executable, str(projections_script)],
            cwd=str(project_root),
            capture_output=True,
            text=True,
            timeout=120  # Projections can take longer
        )
        if result.returncode == 0:
            log(f"  ✓ Successfully ran projections")
            if result.stdout:
                # Print first 500 chars of output
                output = result.stdout.strip()
                if len(output) > 500:
                    log(f"  Output (truncated): {output[:500]}...")
                else:
                    log(f"  Output: {output}")
        else:
            log(f"  ✗ Projections failed (exit code {result.returncode})")
            if result.stderr:
                log(f"  Error: {result.stderr.strip()}")
            return 1
    except subprocess.TimeoutExpired:
        log(f"  ✗ Timeout waiting for projections.py")
        return 1
    except Exception as e:
        log(f"  ✗ Error running projections.py: {e}")
        return 1

    # Verify output files exist
    log("\nStep 6: Verifying output files...")
    all_exist = True
    for filename in data_files:
        filepath = project_root / filename
        if filepath.exists():
            size = filepath.stat().st_size
            log(f"  ✓ {filename} ({size} bytes)")
        else:
            log(f"  ✗ {filename} (missing)")
            all_exist = False

    log("\n" + "=" * 60)
    if all_exist:
        log("✓ Pipeline completed successfully!")
        log("=" * 60)
        return 0
    else:
        log("⚠ Pipeline completed with warnings (some files missing)")
        log("=" * 60)
        return 0  # Don't fail, just warn

if __name__ == "__main__":
    sys.exit(main())
