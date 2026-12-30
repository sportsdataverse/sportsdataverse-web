# Ask: "or", "not" and relative time — scope

**Status:** built 2026-12-30 (`frontend/lib/platform/ask/parse.ts`, `season.ts`; tests `frontend/test/askCollegeTime.test.ts`).
Ask is the question box on `/platform/query`, for signed-in org members only.

## What an answer can be

Ask turns a question into the Query page's URL, so it can say only what that URL can hold (`viewState.ts`):

- Filters are ANDed: a row is kept when every filter holds.
- A column takes one value per operator: `=`, `≠`, `>`, `≥`, `<`, `≤`, contains. The exception is "one of" (`col__in=a,b`),
  which takes a list. There is no "or" across columns and no "none of".
- The tables with metrics (passing, rushing, receiving, defense and the like) are one row a player or team **a season**.
  They have `season`, and no week, date or game column.

So a question is in scope when it is one value per operator, or one list, on columns the table has. For anything else, Ask drops the
filters the words change and lists the words after "ignored:" under the box ("refused" below). It never keeps half of a
condition.

## Or

| Question | Answer |
|---|---|
| "200 or more dropbacks", "200 dropbacks or more" | the comparator (`≥ 200`) |
| "2024 or later", "2024 or earlier" | `season ≥ 2024`, `season ≤ 2024` |
| "2024 or 2025 or later", "2023-2024 or later" | `season ≥` the first year |
| "2024 and before the playoffs", "2018 or before Mahomes" | `season =` that year: the bound counts only where the phrase ends, at the end, at punctuation or at another filter |
| "2018 or since 2022", "2020 and before 2023" | refused: two spans |
| "2024 or 2025", "2022, 2023 and 2024" | `season` from the first to the last, because no year is skipped |
| "2022 or 2025", "2020 and 2024" | `season` one of the two: a range would add the years between |
| "2022 or 2025 or last season", "since 2020 or 2022" | refused, all of it |
| "Bills or Chiefs", "Bills and Chiefs", "Bills/Chiefs", "Bills, Chiefs or Jets" | team one of them: "and" lists rows of each, since no row has two teams |
| "on Alabama and on Georgia" | the same: small words between two teams don't part them |
| "on Alabama or not on Georgia" | refused, both sides |
| "Chiefs or Alabama" | refused: two leagues have two tables |
| "Chiefs QBs or Bills QBs" | refused: words other than small ones part the teams |
| "WRs and TEs" | the receiving table, position one of the two |
| "QBs or RBs" | refused: they are in two tables |
| "on the Chiefs or in 2024" | refused, both sides |
| "EPA/play over 0.2 or success rate over 50%" | refused, both filters: keeping them would mean "and" |
| "at least 10 games or 200 dropbacks" | refused: half of it would leave out rows the question asks for |
| "200 dropbacks or fewer than 10 games" | refused: "or fewer than" starts a second condition |
| "Chiefs QBs home or away 2024", "QBs or kickers" | the words Ask doesn't know are listed; every filter it read stays |

## Not

| Question | Answer |
|---|---|
| "not on the Chiefs", "except the Bills", "other than Alabama", "everyone but the Jets" | team `≠` |
| "excluding 2020", "not in 2020", "not counting 2020" | `season ≠ 2020` |
| "no more than 10 games" | the comparator (`≤ 10`) |
| "not over 10 games", "not QBs", "aren't qualified" | refused, with the filter it denies |
| "not in 2020 or 2021", "not between 2020 and 2022" | refused: `≠` holds one year |
| "neither the Chiefs nor the Bills", "not on the Chiefs or Bills" | refused, both: `≠` holds one team |
| "did not play for the Chiefs in 2024" | the Chiefs are refused; 2024 stays |
| "no drops in 2023", "never sacked", "no-huddle QBs" | the words are listed; every filter stays, because the "no" is about a word Ask doesn't know |
| "No. 1 RBs", "No. Chiefs QBs", "yes or no: Chiefs QBs", "whether or not", "why not", "not only the Chiefs" | not a negation |
| "against the Chiefs", "vs Michigan" | refused: the tables hold a player's own team, not opponents |

## Relative time

| Question | Answer |
|---|---|
| "this season", "last season", "since last season" | that season, by the calendar below |
| "last season or this season", "2023 and last season" | refused, both: one of them alone is half the condition |
| "since 2020 and before last season" | one span: `season ≥ 2020`, `season <` last season |
| "Chiefs or Bills this season" on a college basketball page | both teams, and the NFL's season |
| "last 3 seasons" | refused: it could count the season in progress or not |
| "last week", "week 5", "last 5 games", "since January", "10/12/2025" | refused: no such column in a season table |
| "this year", "last year" | refused: in January, a year and a season are different things |

**Clock.** Seasons are read in **America/New_York** (`ASK_TIME_ZONE`), whatever the reader's own zone, so everyone asking
at one moment gets one answer. Tests pass the time in as `ctx.now`.

| Tables | A season is named by | Runs | Between seasons |
|---|---|---|---|
| nfl, cfb | the year it starts | September to February | "this season" refused; "last season" is the one just played |
| mbb, wbb | the year it ends | November to April | the same |
| other leagues | | | both refused: no calendar here yet |

Whole months, not kickoff dates: "this season" on 1 September can name a season with no rows yet.

## School names

| Question | Answer |
|---|---|
| "Alabama QBs", "college football Rice receiving" | the school |
| "Rice receiving", "Marshall receiving" with no college word and no college page open | not the school: the name is also a common surname |
| "Lakers", "Warriors" on a college basketball page | not a school: a nickname a pro team also has needs the school's name or a college word |
| "QBs named Washington", "DJ Rice", "parker washington", "DUKE JOHNSON" | not the school, on any page: a word Ask doesn't know beside the name reads as the rest of a player's name |

A school is a common surname when at least five NFL players have had it as a last name, counted by
`frontend/scripts/ask_college_teams.py` in nflverse's players file.

## What it would take to go further

- **"None of" a list:** a `col__notin` in the Data API and `viewState.ts` ("not on the Chiefs or Bills").
- **"Or" across columns:** filter groups in the URL and the builder. Not planned.
- **Weeks and last N games:** a game-level table with metrics, and a sum over the chosen rows. The season rates can't be
  averaged into one.
- **NBA, WNBA, NHL and MLB seasons:** one line each in `season.ts`, once Ask reads metrics for those tables.
