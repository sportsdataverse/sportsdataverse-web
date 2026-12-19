"""Validate collector outputs and build a local inventory for repository maintainers."""
import argparse
import csv
import json
import re
from datetime import datetime
from pathlib import Path


def is_project_modified(project, previous):
    def content(row):
        return {key: value for key, value in row.items() if key != "dates"}

    return content(project) != content(previous)


def validate_catalog(projects, users, repositories):
    expected = []
    for line in repositories:
        categories, _, repo = line.partition(",")
        if not categories or not re.fullmatch(r"[\w.-]+/[\w.-]+", repo):
            raise ValueError(f"Malformed repository entry: {line!r}")
        expected.append("https://github.com/" + repo)
    if not expected or len(set(expected)) != len(expected):
        raise ValueError("Expected a nonempty list of unique repositories")
    if [row["urls"]["github"] for row in projects] != expected:
        raise ValueError("Project coverage or order differs from the input manifest")
    contributors = set()
    for row in projects:
        if not all(isinstance(row[k], str) and row[k].strip() for k in ("name", "language")):
            raise ValueError("Missing project name or language")
        if not isinstance(row["contributors"], list) or not isinstance(row["categories"], list):
            raise ValueError("Invalid contributors or categories")
        if not all(isinstance(login, str) and login.strip() for login in row["contributors"]):
            raise ValueError("Invalid contributor login")
        contributors.update(row["contributors"])
        datetime.fromisoformat(row["lastCommit"]["date"])
        if row["latestVersion"] is not None and not isinstance(row["latestVersion"], str):
            raise ValueError("Invalid project version")
        if not all(row["dates"].get(k) for k in ("created", "updated", "lastChecked")):
            raise ValueError("Incomplete project dates")
    if len(users) != len(contributors) or {u["login"] for u in users} != contributors:
        raise ValueError("User inventory differs from project contributors")


def csv_text(value):
    # Versions and other fields may originate in third-party repository metadata.
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=Path("data/input.txt"))
    parser.add_argument("--data", type=Path, default=Path("../frontend/data"))
    args = parser.parse_args()
    projects, users = [
        json.loads((args.data / name).read_text(encoding="utf-8"))
        for name in ("projects.json", "users.json")
    ]
    lines = args.input.read_text(encoding="utf-8").splitlines()
    validate_catalog(projects, users, [line.strip() for line in lines if line.strip()])
    target = args.data / "inventory.csv"
    with target.open("w", encoding="utf-8", newline="") as fp:
        writer = csv.writer(fp)
        writer.writerow(["repository", "language", "version", "contributors", "last_commit"])
        for row in projects:
            writer.writerow([
                row["urls"]["github"], csv_text(row["language"]), csv_text(row["latestVersion"]),
                len(row["contributors"]), row["lastCommit"]["date"],
            ])
    print(f"{target}: {len(projects)} repositories, {len(users)} contributors")


if __name__ == "__main__":
    main()
