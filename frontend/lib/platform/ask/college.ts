/**
 * College team names for Ask, read from the generated list (collegeTeams.ts).
 *
 * A team is filtered by `team_id`, ESPN's id: the cfb, mbb and wbb tables all carry it, while the school's
 * spelling in `pos_team` changes between seasons.
 */
import { COLLEGE_NEIGHBORS, COLLEGE_NICKNAMES_TWICE, COLLEGE_SHARED, COLLEGE_SURNAMES, COLLEGE_TEAMS } from "./collegeTeams.ts";

/** c football, m men's basketball, w women's basketball. */
export type Sport = "c" | "m" | "w";
export const SPORT_OF: Record<string, Sport> = { cfb: "c", mbb: "m", wbb: "w" };

export type CollegeName = {
  id: string;
  school: string;
  sports: string;
  /** "full": school and nickname ("Miami Hurricanes"); "school"; "nickname" alone. */
  how: "full" | "school" | "nickname";
  /** Also a pro team's city or nickname, so it names a college team only when college is said or on screen. */
  shared: boolean;
  /** Also a common last name in the NFL ("Rice", "Marshall"), so off the college pages it needs a college word. */
  surname: boolean;
};

/** A name's words as parse.ts reads them. */
export const nameWords = (s: string): string[] =>
  (s.toLowerCase().match(/[a-z0-9][a-z0-9']*/g) ?? []).map((w) => w.replace(/'s?$/, ""));

const set = (s: string) => new Set(s.split("|"));

function build(): { names: [string[], CollegeName][]; neighbors: Set<string> } {
  const twice = set(COLLEGE_NICKNAMES_TWICE);
  const shared = set(COLLEGE_SHARED);
  const surnames = set(COLLEGE_SURNAMES);
  const neighbors = new Set(COLLEGE_NEIGHBORS.split(" "));
  const names: [string[], CollegeName][] = [];
  for (const line of COLLEGE_TEAMS.trim().split("\n")) {
    const [id, sports, listed, nicks = "", others = ""] = line.split("|");
    const school = listed.replace(/^-/, "");
    const put = (w: string[], how: CollegeName["how"]) =>
      names.push([w, { id, school, sports, how, shared: how !== "full" && shared.has(w.join(" ")), surname: how !== "full" && surnames.has(w.join(" ")) }]);
    const schools = [nameWords(school), ...others.split(";").filter(Boolean).map((o) => o.split(" "))];
    schools.forEach((w, i) => (i > 0 || school === listed) && put(w, "school"));
    for (const nick of nicks.split(";").filter(Boolean).map(nameWords)) {
      schools.forEach((w) => put([...w, ...nick], "full"));
      if (!twice.has(nick.join(" "))) put(nick, "nickname");
      nick.forEach((w) => neighbors.add(w));
    }
  }
  return { names, neighbors };
}
const { names, neighbors } = build();

export const COLLEGE_NAMES: readonly [string[], CollegeName][] = names;
/** Whether a word right beside a school's name makes it another school or team: "Michigan Tech", "Florida Panthers". */
export const isNeighbor = (w: string) => neighbors.has(w);
