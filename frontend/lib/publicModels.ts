import { archive, license } from "./publicData.ts";

// Public cfb_model_artifacts / fg_model.refit_checks.json, fg.arms, checked 2026-12-27.
// Only display aggregate scores. Do not pass the full release payload to a client.
export const fieldGoal = {
  version: "2026-12-12",
  previousVersion: "2026-12-01",
  from: 2004, through: 2026, folds: 23, attempts: 44835,
  card: archive + "/releases/download/cfb_model_artifacts/fg_model.card.json",
  report: archive + "/releases/download/cfb_model_artifacts/fg_model.refit_checks.json",
  checksum: "6e267ea72aad7850aeb3a129bbf535142cde3493873d79643a63b1579af4d522",
  previous: { brier: 0.17395135952277085, slope: 0.9908502387690583, mean: 0.7342797138724981 },
  current: { brier: 0.17389024892746194, slope: 0.9771902473405831, mean: 0.7344207776553976 },
  observed: 0.7345377495260399,
};

function recipe(version: string, arm: typeof fieldGoal.current) {
  return {
    version, brier: arm.brier, slope: arm.slope, meanPredicted: arm.mean,
    slopeDistance: Math.abs(arm.slope - 1),
    predictedMinusObservedPp: (arm.mean - fieldGoal.observed) * 100,
  };
}

const current = recipe(fieldGoal.version, fieldGoal.current);
const previous = recipe(fieldGoal.previousVersion, fieldGoal.previous);

export const scorecard = {
  model: "College football field goal probability",
  attribution: "Adapted from SportsDataverse validation results",
  license, report: fieldGoal.report, reportSha256: fieldGoal.checksum,
  validation: "Leave one season out. These folds also informed tuning.",
  from: fieldGoal.from, through: fieldGoal.through, folds: fieldGoal.folds,
  attempts: fieldGoal.attempts, observed: fieldGoal.observed,
  current, previous,
  currentMinusPrevious: {
    brier: current.brier - previous.brier,
    slopeDistance: current.slopeDistance - previous.slopeDistance,
  },
};

export const reportChecksum = fieldGoal.checksum + "  fg_model.refit_checks.json\n";

export const validationRows = [current, previous].map(arm => ({
  Recipe: arm.version,
  Brier: arm.brier.toFixed(6),
  "Calibration slope": arm.slope.toFixed(3),
  "Distance from 1": arm.slopeDistance.toFixed(4),
  "Predicted makes": (100 * arm.meanPredicted).toFixed(4) + "%",
  "Observed makes": (100 * fieldGoal.observed).toFixed(4) + "%",
  "Gap (pp)": (arm.predictedMinusObservedPp > 0 ? "+" : "") + arm.predictedMinusObservedPp.toFixed(4),
}));

export const reproduce = `import hashlib, json, urllib.request
url = "${fieldGoal.report}"
with urllib.request.urlopen(url, timeout=30) as response:
    raw = response.read()
if hashlib.sha256(raw).hexdigest() != "${fieldGoal.checksum}":
    raise ValueError("This report version changed")
report = json.loads(raw)["fg"]
print(report["paired"]["new-previous_recipe"]["seasons"], "held-out seasons")
arms = report["arms"]
for key in ["new", "previous_recipe"]:
    s = arms[key]
    print(f"{key} Brier {s['brier']:.6f} slope {s['slope']:.3f}")
    print(f"Distance from 1 {abs(s['slope'] - 1):.4f}")
    print(f"Predicted {s['mean_pred']:.4%} observed {s['observed']:.4%}")
    print(f"Gap {100 * (s['mean_pred'] - s['observed']):+.4f} pp")
new, old = arms["new"], arms["previous_recipe"]
print(f"Brier change {new['brier'] - old['brier']:+.7f}")
print(f"Distance change {abs(new['slope'] - 1) - abs(old['slope'] - 1):+.4f}")`;
