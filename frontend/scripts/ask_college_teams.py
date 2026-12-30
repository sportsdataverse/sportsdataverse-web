"""Write lib/platform/ask/collegeTeams.ts: the college teams the Ask box can name.

Run from frontend with:

    uv run --with sdvplot==0.4.0 python scripts/ask_college_teams.py [--check] [players.parquet]

The list is sdvplot's bundled team index (MIT, https://github.com/sportsdataverse/sdvplot), whose team
ids are ESPN's: the `team_id` the Data API's cfb, mbb and wbb tables carry. No hand-typed team.

- Football: FBS, plus the FCS teams the cfb tables also hold (CFB_ALSO). Basketball: Division I.
- A name two schools share is left out, so it stays "didn't understand": "Miami" (Florida and Ohio).
- COLLEGE_SHARED: names that are also a pro team's city or nickname ("Washington", "Memphis", "Tigers").
- COLLEGE_SURNAMES: names that are also the last name of at least SURNAME_MIN players in nflverse's players file
  (CC BY 4.0, 26,514 NFL players; downloaded unless a path is given): "Rice receiving" is Jerry.
- COLLEGE_NEIGHBORS: words that turn a listed name into another school or city ("Michigan" Tech, "Kansas" City).
"""
import io
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

import polars as pl
import sdvplot

OUT = Path("lib/platform/ask/collegeTeams.ts")
LEAGUES = {"cfb": "c", "mbb": "m", "wbb": "w"}
PRO = ("nfl", "nba", "wnba", "mlb", "nhl")
# FCS teams with rows in cfb.passing (the espn_cfb_passing release, 2004-2026): Florida A&M and Idaho
CFB_ALSO = {"50", "70"}
PLAYERS = "https://github.com/nflverse/nflverse-data/releases/download/players/players.parquet"
# Drake has 5 (Marshall 39, Rice 18); Baylor, the next school down, has 4 and Duke 3, which read as the schools
SURNAME_MIN = 5
STATES = {"FL": "Florida", "OH": "Ohio", "NY": "New York", "PA": "Pennsylvania", "CA": "California", "MD": "Maryland", "IL": "Illinois"}


def tokens(name: str) -> tuple[str, ...]:
    """The words parse.ts reads in a name (its TOKEN_RE and `'s` rule), so both sides compare alike."""
    return tuple(re.sub(r"'s?$", "", w.lower()) for w in re.findall(r"[a-z0-9][a-z0-9']*", name, re.I))


def fold(name: str | None) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", name or "") if not unicodedata.combining(c)).replace("ʻ", "'")


def last_names() -> pl.DataFrame:
    path = next((a for a in sys.argv[1:] if not a.startswith("-")), None)
    if path is None:
        with urllib.request.urlopen(PLAYERS, timeout=60) as r:  # noqa: S310
            path = io.BytesIO(r.read())
    return pl.read_parquet(path, columns=["last_name"]).drop_nulls().group_by("last_name").len()


def main() -> int:
    teams = pl.concat([sdvplot.teams(lg) for lg in LEAGUES], how="diagonal_relaxed")
    alias = pl.concat([sdvplot.aliases(lg) for lg in LEAGUES]).filter(pl.col("id_system").is_in(["name", "cfbd", "sdvplotr"]))
    other: dict[str, set[str]] = {}
    for team_id, value in alias.select("team_id", "value").unique().iter_rows():
        other.setdefault(team_id, set()).add(value)

    schools: dict[str, dict] = {}
    everyone: dict[str, set[tuple[str, ...]]] = {}  # every division's names, for the neighbour words
    for r in teams.iter_rows(named=True):
        lg, tid = r["league"], r["team_id"]
        name = fold(r["name"])
        place = fold(r["location"]) or fold(r["short_name"]) or name
        mascot = name[len(place):].strip() if name.startswith(place) else ""
        found = {place, fold(r["short_name"]), *(fold(v) for v in other.get(tid, ()))}
        everyone.setdefault(tid, set()).update(t for v in found if (t := tokens(v)))
        listed = r["division"] == "FBS" or tid in CFB_ALSO if lg == "cfb" else r["division"] == "DI"
        s = schools.setdefault(tid, {"flags": "", "place": place, "mascots": [], "names": set(), "division1": False})
        s["division1"] |= listed or r["division"] == "FCS"
        if mascot and mascot not in s["mascots"]:
            s["mascots"].append(mascot)
        s["names"] |= found
        if listed:
            s["flags"] += LEAGUES[lg]

    for s in schools.values():
        s["names"] |= {f"{m[1]} {STATES[m[2]]}" for n in s["names"] if (m := re.fullmatch(r"(.+?) \(?([A-Z]{2})\)?", n)) and m[2] in STATES}
        whole = {tokens(m) for m in s["mascots"]}
        # full names are school + mascot (parse.ts joins them); a short all-capitals code is a guess ("OSU"), unless it is the school's name
        own = {tokens(s["place"])}
        s["phrases"] = sorted(
            {t for n in s["names"] if (t := tokens(n)) and t not in own
             and not any(t[-len(m):] == m for m in whole)
             and not re.search(r"\b(lady|cowgirls)\b", n, re.I)
             and not (re.fullmatch(r"[A-Z&-]{2,5}", n) and n not in {fold(x) for x in teams.filter(pl.col("short_name") == n)["short_name"]})}
        )

    listed = {i: s for i, s in schools.items() if s["flags"]}
    owners: dict[tuple[str, ...], set[str]] = {}
    for i, s in schools.items():
        if s["division1"]:
            for p in [tokens(s["place"]), *s["phrases"], *(tokens(m) for m in s["mascots"])]:
                owners.setdefault(p, set()).add(i)
            # "Miami (OH)" makes a bare "Miami" two schools
            if m := re.fullmatch(r"(.+) \([A-Z]{2}\)", s["place"]):
                owners.setdefault(tokens(m[1]), set()).add(i)
    shared = {p for p, ids in owners.items() if len(ids) > 1}

    pro: set[tuple[str, ...]] = set()
    pro_places: set[tuple[str, ...]] = set()
    for lg in PRO:
        for r in sdvplot.teams(lg).iter_rows(named=True):
            if place := fold(r["location"]):
                pro_places.add(tokens(place))
                nick = tokens(fold(r["name"])[len(place):])
                pro |= {tokens(place), nick}
                if lg in ("nba", "wnba"):
                    pro.add(nick[-1:])  # "Blazers" is Portland's too, beside UAB's

    names = {p for s in listed.values() for p in [tokens(s["place"]), *s["phrases"]] if p not in shared}
    neighbours: set[str] = set()
    for p in {p for ps in everyone.values() for p in ps} | pro_places:
        if p in names:
            continue
        for a in range(len(p)):
            for b in range(a + 1, len(p) + 1):
                if b - a < len(p) and p[a:b] in names:
                    neighbours |= {*p[a - 1:a], *p[b:b + 1]}

    # a mascot's words count as neighbours in parse.ts already, and these say nothing about a name
    neighbours -= {w for s in listed.values() for m in s["mascots"] for w in tokens(m)} | {"a", "and", "in", "or", "the"}

    lines = []
    for i, s in sorted(listed.items(), key=lambda kv: int(kv[0])):
        place = tokens(s["place"])
        own = [" ".join(p) for p in s["phrases"] if p not in shared]
        nick = [m for m in s["mascots"]]
        lines.append(f"{i}|{s['flags']}|{s['place'] if place not in shared else '-' + s['place']}|{';'.join(nick)}|{';'.join(own)}".rstrip("|"))
    said = {p for p in names | {tokens(m) for s in listed.values() for m in s["mascots"]} if p in pro}
    twice = {tokens(m) for s in listed.values() for m in s["mascots"]} & shared
    players: dict[tuple[str, ...], int] = {}
    for name, n in last_names().iter_rows():
        players[tokens(fold(name))] = players.get(tokens(fold(name)), 0) + n
    surnames = {p for p in names | {tokens(m) for s in listed.values() for m in s["mascots"]} if players.get(p, 0) >= SURNAME_MIN}
    count = {lg: sum(f in s["flags"] for s in listed.values()) for lg, f in LEAGUES.items()}
    v = sdvplot.versions()
    words = lambda ps: "|".join(sorted(" ".join(p) for p in ps))  # noqa: E731
    text = f"""// Generated by scripts/ask_college_teams.py from sdvplot {v['sdvplot']}'s team index (MIT). Do not edit.
// {count['cfb']} football, {count['mbb']} men's and {count['wbb']} women's basketball teams.

/** One school a line: ESPN team id | sports (c football, m men's, w women's basketball) | school | nicknames | other names.
 *  A leading "-" means the school's plain name is two schools' and names neither. */
export const COLLEGE_TEAMS = `
{chr(10).join(lines)}
`;

/** Nicknames more than one Division I school has: they name none of them. */
export const COLLEGE_NICKNAMES_TWICE = `{words(twice)}`;

/** School names and nicknames that are also a pro team's city or nickname (NFL, NBA, WNBA, MLB, NHL). */
export const COLLEGE_SHARED = `{words(said)}`;

/** School names that are also the last name of {SURNAME_MIN} or more NFL players (nflverse's players file, CC BY 4.0). */
export const COLLEGE_SURNAMES = `{words(surnames)}`;

/** Words that, right beside a school's name, make another school or a city: "Michigan Tech", "Kansas City".
 *  The words of every nickname above count too: "Florida Panthers" is not the Gators. */
export const COLLEGE_NEIGHBORS = `{' '.join(sorted(neighbours))}`;
"""
    if "--check" in sys.argv:
        same = OUT.read_text(encoding="utf8") == text
        print("up to date" if same else f"{OUT} is stale")
        return 0 if same else 1
    OUT.write_text(text, encoding="utf8", newline="\n")
    print(count, len(text), "bytes", len(neighbours), "neighbour words", len(shared), "shared")
    return 0


if __name__ == "__main__":
    sys.exit(main())
