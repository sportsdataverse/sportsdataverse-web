"""From frontend run python scripts/public-coverage.py DIRECTORY.

Use local copies of ESPN via SDV public releases named <tag>-<year>.csv.
Emit nonblank counts only for catalog fields and checksum-verified releases.
"""
import csv
import hashlib
import json
import subprocess
import sys
from pathlib import Path

catalog = json.loads(subprocess.check_output([
    "node", "--experimental-strip-types", "--input-type=module", "-e",
    'import {datasets} from "./lib/publicData.ts"; console.log(JSON.stringify(datasets))'
]))
counts = {}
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
            size = 0
            for row in reader:
                size += 1
                for field in fields:
                    value = (row[field] or "").strip().lower()
                    if field == "full_name" and value == "- team":
                        continue
                    if value not in {"", "na", "n/a", "nan", "none", "null", "-"}:
                        fields[field] += 1
            if size != release["rowCount"]:
                raise ValueError(f"Unexpected row count for {name}")
            counts[digest] = {"rows": size, "populated": fields}

Path("content/publicCoverage.json").write_text(
    json.dumps(counts, indent=2) + "\n", encoding="utf8", newline="\n"
)
