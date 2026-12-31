"""From frontend run python scripts/public-coverage.py DIRECTORY.

Use local copies of ESPN via SDV public releases named <tag>-<year>.csv.
Emit presence counts and numeric checks for catalog fields and checksum-verified releases.
"""
import csv
import hashlib
import json
import math
import subprocess
import sys
from pathlib import Path

catalog = json.loads(subprocess.check_output([
    "node", "--experimental-strip-types", "--input-type=module", "-e",
    'import {datasets} from "./lib/publicData.ts"; console.log(JSON.stringify(datasets))'
]))
counts, numeric = {}, {}
numeric_fields = {"season", "home_score", "away_score", "value"}
for dataset in catalog:
    for release in dataset["releases"]:
        name = f'{dataset["tag"]}-{release["year"]}.csv'
        path = Path(sys.argv[1]) / name
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if digest != release["sha256"]:
            raise ValueError(f"Unexpected release checksum for {name}")
        with path.open(encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            fields = {k: 0 for k in dataset["fields"] if k in reader.fieldnames}
            audit = {k: dict(zeroes=0, invalid=0, nonfinal=0, excludedZeroes=0)
                     for k in fields if k in numeric_fields}
            size = 0
            for row in reader:
                size += 1
                for field in fields:
                    value = (row[field] or "").strip().lower()
                    if field == "full_name" and value == "- team":
                        continue
                    if value not in {"", "na", "n/a", "nan", "none", "null", "-"}:
                        fields[field] += 1
                        if field not in audit:
                            continue
                        stats = audit[field]
                        try:
                            number = float(value)
                        except ValueError:
                            number = math.nan
                        score = field in {"home_score", "away_score"}
                        if not math.isfinite(number) or (score and (number < 0 or not number.is_integer())):
                            stats["invalid"] += 1
                            continue
                        stats["zeroes"] += int(number == 0)
                        if score and row["status_type_name"] != "STATUS_FINAL":
                            stats["nonfinal"] += 1
                            stats["excludedZeroes"] += int(number == 0)
            if size != release["rowCount"]:
                raise ValueError(f"Unexpected row count for {name}")
            numeric[digest] = audit
            counts[digest] = {"rows": size, "populated": fields}

Path("content/publicCoverage.json").write_text(
    json.dumps(counts, indent=2) + "\n", encoding="utf8", newline="\n"
)

Path("content/publicNumbers.json").write_text(
    json.dumps(numeric, indent=2) + "\n", encoding="utf8", newline="\n"
)
