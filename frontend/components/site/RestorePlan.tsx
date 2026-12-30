import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import type { PlanFile } from "@lib/releasePlan";
import { comparePlan, inspectPlan, manifestLimit } from "@lib/restorePlan";

const action = buttonVariants({ variant: "outline", className: "min-h-11" });

type Props = {
  releases: PlanFile[];
  ids: string[];
  select: (ids: string[]) => void;
};

export default function RestorePlan({ releases, ids, select }: Props) {
  const [review, setReview] = useState<ReturnType<typeof inspectPlan> | null>(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const diff = review?.ok ? comparePlan(ids, review.ids) : null;

  async function read(file: File) {
    setReview(null);
    setError("");
    if (file.size > manifestLimit) {
      setError("Choose a JSON file up to 64 KiB.");
      return;
    }
    setReading(true);
    try {
      setReview(inspectPlan(await file.text(), releases));
    } catch {
      setError("Choose a valid version 1 JSON plan from Open releases. Your selection is unchanged.");
    } finally {
      setReading(false);
    }
  }

  return <div className="min-w-0 space-y-2 pb-2 text-sm">
    <p>Check a saved JSON plan on this device. The file stays local. Restored links come from this archive.</p>
    <label className="grid min-w-0 gap-1">Plan file · up to 64 KiB
      <input type="file" accept=".json,application/json" disabled={reading} className="min-h-11 min-w-0 max-w-full py-2"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void read(file);
        }} />
    </label>
    {reading && <p role="status">Checking plan…</p>}
    {error && <p role="alert">{error}</p>}
    {review && !review.ok && <p role="alert">Cannot restore this plan.
      {review.unavailable > 0 && ` ${review.unavailable} unavailable.`}
      {review.changed.length > 0 && " The following files changed. " + review.changed.join(", ") + "."}
      {" "}Your selection is unchanged.</p>}
    {review?.ok && diff && <>
      <p role="status">Matched {review.ids.length} {review.ids.length === 1 ? "file" : "files"} · {review.total.toLocaleString("en-US")} rows.
        {" "}{diff.additions.length === 0 && diff.removed.length === 0
          ? "Already selected."
          : `Replacing adds ${diff.additions.length} and removes ${diff.removed.length}.`}</p>
      <div className="flex flex-wrap gap-2">
        {diff.additions.length > 0 && <button className={action} onClick={() => select(diff.combined)}>Add to selection</button>}
        {diff.removed.length > 0 && <button className={action} onClick={() => select(review.ids)}>Replace selection</button>}
      </div>
    </>}
  </div>;
}
