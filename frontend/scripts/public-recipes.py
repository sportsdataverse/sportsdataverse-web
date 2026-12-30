"""Build the NBA answer key from checked season files, independently of DuckDB.

Run python scripts/public-recipes.py DIRECTORY from frontend. Use local files
named espn_nba_team_season_stats-YEAR.csv. ESPN via SportsDataverse, CC BY 4.0.
"""
import csv
import hashlib
import json
import sys
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path


def answers(team, r):
    games = r["gamesPlayed"]
    values = {
        "threes": r["threePointFieldGoalsMade"] / games,
        "events": (r["blocks"] + r["steals"]) / games,
        "mix": 100 * r["threePointFieldGoalsAttempted"] / r["fieldGoalsAttempted"],
        "arc": 300 * r["threePointFieldGoalsMade"] / r["points"],
        "line": 100 * r["freeThrowsMade"] / r["points"],
        "pressure": 100 * r["freeThrowsAttempted"] / r["fieldGoalsAttempted"],
        "assisted": 100 * r["assists"] / r["fieldGoalsMade"],
        "boards": 100 * r["offensiveRebounds"] / r["totalRebounds"],
        "efg": 50 * (3 * r["threePointFieldGoalsMade"] + 2 * r["twoPointFieldGoalsMade"]) / r["fieldGoalsAttempted"],
    }
    return {"team": team, "games": int(games), **{
        key: float(v.quantize(Decimal(".01"), rounding=ROUND_HALF_UP)) for key, v in values.items()
    }}


index = Path("content/publicSeasons.ts").read_text(encoding="utf8")
manifest = json.loads(index[index.index("["):index.rindex("]") + 1])
key = {}
for release in manifest:
    year, tag = release["year"], release["tag"]
    if tag != "espn_nba_team_season_stats":
        continue
    path = Path(sys.argv[1]) / f"{tag}-{year}.csv"
    if hashlib.sha256(path.read_bytes()).hexdigest() != release["sha256"]:
        raise ValueError(f"Unexpected source checksum for {path.name}")
    teams = {}
    with path.open(encoding="utf-8-sig") as stream:
        for row in csv.DictReader(stream):
            stats = teams.setdefault(row["team_abbreviation"], {})
            if row["stat_name"] in stats:
                raise ValueError(f"Duplicate team statistic in {path.name}")
            stats[row["stat_name"]] = Decimal(row["value"])
    key[year] = [answers(team, stats) for team, stats in sorted(teams.items())]

if set(key) != {2024, 2025, 2026} or any(len(rows) != 30 for rows in key.values()):
    raise ValueError("Expected three seasons with 30 teams each")
Path("content/recipeAnswers.json").write_text(json.dumps(key, separators=(",", ":")) + "\n", encoding="utf8", newline="\n")
