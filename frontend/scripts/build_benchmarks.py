"""Rebuild the reviewed table from the three local team_season_stats_YYYY.csv releases."""
import csv
import hashlib
import io
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ["gamesPlayed", "avgPoints", "totalRebounds", "avgRebounds",
          "assistTurnoverRatio", "avgAssists", "avgTurnovers", "fieldGoalPct", "threePointPct"]
PINS = dict(re.findall(r'\["(\d{4})\.csv", "([a-f0-9]{64})"\]', (ROOT / "lib/publicSql.ts").read_text(encoding="utf-8")))


def load(path):
    data = path.read_bytes()
    teams = {}
    for row in csv.DictReader(io.StringIO(data.decode("utf-8-sig"))):
        year, stat = row["season"], row["stat_name"]
        if stat not in FIELDS:
            continue
        team = teams.setdefault((year, row["team_abbreviation"]), {})
        value = float(row["value"])
        if stat in team or not math.isfinite(value) or value < 0:
            raise ValueError((year, stat))
        team[stat] = int(value) if value.is_integer() else value
    years = {key[0] for key in teams}
    if len(years) != 1 or len(teams) != 30 or hashlib.sha256(data).hexdigest() != PINS[years.pop()]:
        raise ValueError(path)
    return [dict(year=int(year), code=code, **{s: team[s] for s in FIELDS})
            for (year, code), team in sorted(teams.items())]


if __name__ == "__main__":
    rows = [row for path in sys.argv[1:] for row in load(Path(path))]
    if len(rows) != 90 or len({row["year"] for row in rows}) != 3:
        raise ValueError("Supply the 2024, 2025 and 2026 CSVs")
    lines = [json.dumps(row, separators=(",", ":")) for row in sorted(rows, key=lambda row: row["year"])]
    (ROOT / "content/teamBenchmarks.json").write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf-8", newline="\n")
