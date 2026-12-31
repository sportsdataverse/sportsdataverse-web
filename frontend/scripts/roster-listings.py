"""Build the roster supplement from the same checked CSV copies as public-lookup.py.

Run from frontend with python scripts/roster-listings.py DIRECTORY.
Only the ESPN roster releases below participate. Assign equality groups within
one league and edition, never persist provider IDs or infer identity from names.
"""
import csv
import hashlib
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

tags = {"espn_nba_rosters": "NBA", "espn_mens_college_basketball_rosters": "MBB"}
manifest = Path("content/publicSeasons.ts").read_text(encoding="utf8")
archive = json.loads(Path("content/publicLookup.json").read_text(encoding="utf8"))["rosters"]
sources, groups, entries = {}, {}, defaultdict(list)
for release in json.loads(manifest[manifest.index("["):manifest.rindex("]") + 1]):
    tag, year = release["tag"], release["year"]
    if tag not in tags:
        continue
    league = tags[tag]
    path = Path(sys.argv[1]) / f"{tag}-{year}.csv"
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != release["sha256"]:
        raise ValueError(f"Unexpected release for {path.name}")
    sources[f"{league}-{year}"] = digest
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            team, name = row["team_display_name"], row["full_name"]
            if not team or not name or name == "- Team":
                continue
            if row["season"] != str(year):
                raise ValueError("Season mismatch")
            position = row["position_abbreviation"].strip()
            raw = row["athlete_id"]
            group = 0
            if re.fullmatch(r"[1-9][0-9]{0,13}", raw):
                group = groups.setdefault((tag, raw), len(groups) + 1)
            entries[league, year, team, name].append([position if position != "NA" else "", group])

# Keep one array per public name reference. Some same-team names occur twice.
rows = [entries.pop((league, year, team, name))
        for league, year, team, names in archive for name in names]
if entries:
    raise ValueError("Refresh publicLookup first")
snapshot = json.dumps(archive, ensure_ascii=False, separators=(",", ":")).encode()
output = {"lookup": hashlib.sha256(snapshot).hexdigest(), "sources": sources, "rows": rows}
Path("content/rosterListings.json").write_text(json.dumps(output, separators=(",", ":")) + "\n", encoding="utf8", newline="\n")
