"""Rebuild the five derived public snapshots without modifying them.

From frontend run python scripts/check-lineage.py DIRECTORY with reviewed
<tag>-<year>.csv inputs. Use --write only when refreshing the proof.
"""
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
inputs = Path(sys.argv[1]).resolve()
artifacts = ["teamBenchmarks", "publicLookup", "rosterListings", "publicCoverage", "publicNumbers"]
manifest = root / "content/releaseLineage.json"
catalog = json.loads(subprocess.check_output([
    "node", "--experimental-strip-types", "--input-type=module", "-e",
    'import {datasets} from "./lib/publicData.ts"; console.log(JSON.stringify(datasets))'
], cwd=root))
pins, stats = {}, []
for source in catalog:
    for release in source["releases"]:
        path = inputs / f'{source["tag"]}-{release["year"]}.csv'
        if hashlib.sha256(path.read_bytes()).hexdigest() != release["sha256"]:
            raise ValueError(f"Release changed: {path.name}")
        pins[f'{source["slug"]}.{release["year"]}'] = release["sha256"]
        if source["slug"] == "nba-team-stats":
            stats.append(path)

with tempfile.TemporaryDirectory() as directory:
    work = Path(directory)
    for filename in ["content/publicSeasons.ts", "lib/publicData.ts", "lib/publicSql.ts",
                     "scripts/build_benchmarks.py", "scripts/public-lookup.py",
                     "scripts/roster-listings.py", "scripts/public-coverage.py"]:
        (work / filename).parent.mkdir(exist_ok=True)
        shutil.copyfile(root / filename, work / filename)
    for script, args in [("build_benchmarks", stats), ("public-lookup", [inputs]),
                         ("roster-listings", [inputs]), ("public-coverage", [inputs])]:
        subprocess.run([sys.executable, "-I", f"scripts/{script}.py", *args], cwd=work, check=True)
    for name in artifacts:
        relative = f"content/{name}.json"
        if json.loads((work / relative).read_text("utf8")) != json.loads((root / relative).read_text("utf8")):
            raise ValueError(f"Derived snapshot differs: {name}")

# Use the same JSON serialization as the server across Windows and Unix.
proofs = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    """import {readFileSync} from 'node:fs';
    import {createHash} from 'node:crypto';
    const pairs = process.argv.slice(1).map(name => {
      const value = JSON.parse(readFileSync('content/' + name + '.json', 'utf8'));
      return [name, createHash('sha256').update(JSON.stringify(value)).digest('hex')];
    });
    console.log(JSON.stringify(Object.fromEntries(pairs)))""", *artifacts
], cwd=root))
result = {"sources": pins, "snapshots": proofs}
if sys.argv[2:] == ["--write"]:
    manifest.write_text(json.dumps(result, indent=2) + "\n", encoding="utf8", newline="\n")
elif json.loads(manifest.read_text("utf8")) != result:
    raise ValueError("Review changed inputs and derived files before refreshing lineage")
print(f"{len(pins)} verified inputs, {len(proofs)} matching snapshots")
