// These fixtures have no correspondence with accounts, entitlements or saved projects.
export const seats = {
  Sky: { club: "North", role: "owner", sources: ["Scores", "Tracking"] },
  Lin: { club: "North", role: "editor", sources: ["Scores"] },
  Max: { club: "North", role: "viewer", sources: [] },
  Jo: { club: "North", role: "unseated", sources: [] },
  Bo: { club: "South", role: "owner", sources: ["Scores", "Tracking"] },
} as const;
export type Seat = keyof typeof seats;
export const members = Object.keys(seats) as Seat[];
export const reports = [
  { name: "Game recap", source: "Scores", field: "Scoring detail", keeper: "Lin", job: "Weekly recap", shared: "Max" },
  { name: "Shot chart", source: "Tracking", field: "Shot coordinates", keeper: "Sky", job: "Daily chart", shared: "Lin" },
] as const;
export type Report = (typeof reports)[number];
export type LinkState = "none" | "view" | "expired";

export function eligibility(person: Seat) {
  const seat = seats[person];
  if (seat.club !== "North") return "Outside North";
  if (seat.role === "unseated") return "A North seat is required";
  return null;
}

export function access(person: Seat, report: Report, link: LinkState, removed?: Seat) {
  const denied = person === removed ? "Seat revoked" : eligibility(person);
  const seat = seats[person];
  const owner = !denied && seat.role === "owner";
  const edit = owner || (!denied && seat.role === "editor" && report.keeper === person);
  const viaRole = owner ? "North owner" : edit ? "Assigned editor" : null;
  const existing = report.shared === person;
  const read = !denied && (edit || existing || link === "view");
  const download = read && seat.sources.some(source => source === report.source);
  return {
    reason: denied ?? viaRole ?? (existing ? "Existing report share" :
      link === "view" ? "Test link · view only" : link === "expired" ? "Test link expired" : "No share"),
    read, edit, download, transfer: owner, delete: owner,
    hidden: [...(read ? [] : ["Report summary"]), ...(download ? [] : [report.field]), ...(owner ? [] : ["Owner notes"])],
  };
}
