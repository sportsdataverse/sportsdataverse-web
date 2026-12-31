// Offline only. Capture all check and thread pages for the reviewed head first.
// node scripts/review-receipt.mjs <review.json >receipt.json
import { readFileSync } from "node:fs";

const text = value => typeof value === "string" && value.trim() !== "";
const sha = value => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
const routes = list => Array.isArray(list) && list.every(x => text(x) && x.startsWith("/"));
const finite = n => typeof n === "number" && Number.isFinite(n);

function evaluateExample({ operation, inputs, expected }) {
  if (!Array.isArray(inputs) || !inputs.length || !inputs.every(finite) || !finite(expected)) {
    throw new Error("Provide a numeric example with inputs and expected result");
  }
  let actual;
  if (operation === "sum") actual = inputs.reduce((a, b) => a + b);
  else if (operation === "pages" && inputs.length === 2 && inputs[0] >= 0 && inputs[1] > 0) {
    actual = Math.ceil(inputs[0] / inputs[1]);
  } else throw new Error("Supported calculations are sum and pages (rows, page size)");
  return { operation, inputs, expected, actual };
}

function reviewOutcome(result) {
  switch (result) {
    case "quota": case "skipped": case "cancelled": case "reviewed": case "pending":
      return result;
    default: return "unknown";
  }
}

export function reviewReceipt(input) {
  const { pr, head, base, requiredChecks, recommendation, changedRoutes, journeys } = input;
  if (!Number.isSafeInteger(pr) || pr <= 0 || !sha(head) || !sha(base)) {
    throw new Error("Provide a PR number and full head and base commit IDs");
  }
  if (!Array.isArray(input.commits) || !input.commits.every(sha) || !input.commits.includes(head)) {
    throw new Error("Provide all PR commits through the reviewed head");
  }
  if (!Array.isArray(requiredChecks) || !requiredChecks.every(text) ||
      !routes(changedRoutes) || !Array.isArray(journeys)) {
    throw new Error("Supply branch requirements, changed routes and exercised journeys explicitly");
  }
  const holds = [];
  if (input.complete !== true) holds.push("GitHub or branch rule capture incomplete");
  if (input.changesRequested !== false) holds.push("Check outstanding change requests");
  const rounds = input.rounds.map(({ round, head, base, note }) => ({ round, head, base, note }));
  if (rounds.length !== 5) holds.push("Expected five review rounds");
  for (let i = 1; i <= 5; i++) {
    const round = rounds.find(r => r.round === i);
    if (!round || round.head !== head || round.base !== base || !text(round.note)) {
      holds.push("Missing or stale review evidence for round " + i);
    }
  }

  // Take the latest attempt for each context from the capture. Never infer
  // protection from success or treat a check from another commit as current.
  const checks = input.checks.map(({ id, name, status, conclusion, head: oid }) => {
    if (!Number.isSafeInteger(id) || id < 1 || !text(name) || !text(status)) throw new Error("Invalid check");
    if (oid !== head) holds.push("Stale check " + name);
    return { id, name, status, conclusion: conclusion ?? null, head: oid, required: requiredChecks.includes(name) };
  });
  for (const name of requiredChecks) {
    const matches = checks.filter(c => c.name === name);
    if (matches.length !== 1) holds.push("Missing or ambiguous required check " + name);
    else if (matches[0].status !== "completed" || matches[0].conclusion !== "success") {
      holds.push(name + " reported " + (matches[0].conclusion ?? matches[0].status));
    }
  }

  const reviewers = input.reviewers.map(({ name, result, head: oid }) => ({
    name, result: reviewOutcome(result), stale: oid !== head,
  }));
  const threads = input.threads.map(({ id, resolved, previouslyResolved, comments, accepted, patch }) => {
    if (!text(id) || !Array.isArray(comments)) throw new Error("Invalid review thread");
    const reopened = previouslyResolved === true && resolved === false;
    if (resolved !== true) holds.push((reopened ? "Reopened" : "Unresolved") + " thread " + id);
    if (accepted && (!sha(patch) || !input.commits.includes(patch))) holds.push("Missing patch for " + id);
    return {
      id, resolved, reopened, accepted: !!accepted, patch: accepted ? patch : null,
      comments: comments.map(({ id, commit }) => ({ id, commit, stale: commit !== head })),
    };
  });
  const covered = journeys.filter(j => j.head === head && j.passed === true).map(j => j.route);
  const uncovered = changedRoutes.filter(route => !covered.includes(route));
  for (const route of uncovered) holds.push("No passing journey for " + route);
  const example = evaluateExample(input.example);
  if (example.actual !== example.expected) holds.push("Independent calculation differs");
  if (recommendation !== "approve" || !text(input.rationale)) holds.push("Approval with rationale outstanding");
  return {
    pr, head, base, rounds, checks, reviewers, threads, changedRoutes, covered, uncovered, example,
    holds, recommendation: holds.length ? "hold" : "approve", rationale: input.rationale,
    capturedAt: new Date().toISOString(),
  };
}

if (import.meta.main) {
  const receipt = reviewReceipt(JSON.parse(readFileSync(0, "utf8")));
  console.log(JSON.stringify(receipt, null, 2));
  if (receipt.holds.length) process.exitCode = 1;
}
