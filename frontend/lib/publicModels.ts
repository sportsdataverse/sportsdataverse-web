import { archive } from "./publicData.ts";

// Public cfb_model_artifacts / fg_model.refit_checks.json, fg.arms, checked 2026-12-27.
// Only display aggregate scores. Do not pass the full release payload to a client.
export const fieldGoal = {
  version: "2026-12-12",
  from: 2004, through: 2026, folds: 23, attempts: 44835,
  card: archive + "/releases/download/cfb_model_artifacts/fg_model.card.json",
  report: archive + "/releases/download/cfb_model_artifacts/fg_model.refit_checks.json",
  checksum: "6e267ea72aad7850aeb3a129bbf535142cde3493873d79643a63b1579af4d522",
  previous: { brier: 0.17395135952277085, slope: 0.9908502387690583, mean: 0.7342797138724981 },
  current: { brier: 0.17389024892746194, slope: 0.9771902473405831, mean: 0.7344207776553976 },
  observed: 0.7345377495260399,
};

export const validationRows = [fieldGoal.current, fieldGoal.previous].map((arm, i) => ({
  Recipe: i === 0 ? fieldGoal.version : "2026-12-01",
  Brier: arm.brier.toFixed(6),
  "Calibration slope": arm.slope.toFixed(3),
  "Predicted makes": (100 * arm.mean).toFixed(2) + "%",
  "Observed makes": (100 * fieldGoal.observed).toFixed(2) + "%",
}));

export const reproduce = `import hashlib, json, urllib.request
url = "${fieldGoal.report}"
with urllib.request.urlopen(url) as response:
    raw = response.read()
if hashlib.sha256(raw).hexdigest() != "${fieldGoal.checksum}":
    raise ValueError("This report version changed")
report = json.loads(raw)["fg"]
print(report["paired"]["new-previous_recipe"]["seasons"], "held-out seasons")
for key in ["new", "previous_recipe"]:
    s = report["arms"][key]
    print(key, round(s["brier"], 6), round(s["slope"], 3))
    print(round(100 * s["mean_pred"], 2), round(100 * s["observed"], 2))`;
