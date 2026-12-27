"""Build publicLookup.json from verified local copies named <tag>-<year>.csv.

Run from frontend with python scripts/public-lookup.py DIRECTORY. Public data
from ESPN via SportsDataverse (CC BY 4.0). Never serialize provider identifiers.
"""
import csv
import hashlib
import json
import sys
from pathlib import Path

index = Path("content/publicSeasons.ts").read_text(encoding="utf8")
manifest = json.loads(index[index.index("["):index.rindex("]") + 1])
players = {}
games = {}
for release in manifest:
    year = release["year"]
    tag = release["tag"]
    if tag not in ("espn_nba_rosters", "espn_mens_college_basketball_rosters", "espn_nba_schedules"):
        continue
    path = Path(sys.argv[1]) / f"{tag}-{year}.csv"
    if hashlib.sha256(path.read_bytes()).hexdigest() != release["sha256"]:
        raise ValueError(f"Unexpected source checksum for {path.name}")
    with path.open(encoding="utf-8-sig") as stream:
        for row in csv.DictReader(stream):
            if tag.endswith("_rosters"):
                league = "NBA" if tag == "espn_nba_rosters" else "MBB"
                team, name = row["team_display_name"], row["full_name"]
                if name and name != "- Team" and team:
                    players.setdefault((league, year, team), set()).add(name)
            elif tag == "espn_nba_schedules" and row["status_type_name"] == "STATUS_FINAL":
                # Skip postponements. Deduplicate by source event before dropping the source ID.
                games[year, row["game_id"]] = [
                    year, row["game_date"], row["away_display_name"], row["home_display_name"],
                    int(row["away_score"]), int(row["home_score"]),
                ]

with Path("content/publicLookup.json").open("w", encoding="utf8", newline="\n") as output:
    def lines(records):
        return ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in records)
    output.write('{"rosters":[\n')
    output.write(lines([*key, sorted(names)] for key, names in sorted(players.items())))
    output.write('],\n"games":[\n')
    output.write(lines(sorted(games.values(), reverse=True)))
    output.write(']}\n')
