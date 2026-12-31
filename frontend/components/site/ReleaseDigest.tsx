import { Button } from "@components/ui/button";
import type { releaseDigest } from "@lib/releaseDigest";

export default function ReleaseDigest({ digest, checked, consent, busy, issue, issued }: {
  digest: ReturnType<typeof releaseDigest>;
  checked: boolean;
  consent: (enabled: boolean) => void;
  busy: boolean;
  issue: () => void;
  issued: boolean;
}) {
  return <section aria-label="Change digest" className="min-w-0 space-y-3 border-t pt-4 [overflow-wrap:anywhere]">
    <h3 className="text-lg font-semibold">Change digest · {digest.items.length} files</h3>
    <p>After <time>{digest.start}</time> through <time>{digest.end}</time> (UTC).</p>
    {!digest.items.length && <p>{digest.empty}</p>}
    <ol className="space-y-3">
      {digest.items.map(item => <li className="rounded-md border p-3" key={item.file}>
        <h4 className="font-bold">{item.file}</h4>
        {!!item.studies.length && <p>Check saved studies · {item.studies.join(", ")}</p>}
        <ul>{item.included.map(change => <li key={change.key}>{change.reason}</li>)}</ul>
        <div className="flex flex-wrap gap-x-4">
          <a href={"#previous-" + item.file} className="inline-flex min-h-11 items-center underline">Previous snapshot</a>
          <a href={"#current-" + item.file} className="inline-flex min-h-11 items-center underline">Current edition</a>
        </div>
      </li>)}
    </ol>
    <h4 className="font-semibold">Rule decisions</h4>
    {digest.files.map(file => <section className="border-t py-2" key={file.file}>
      <h5 className="font-semibold">{file.file}</h5>
      {file.current && <div className="grid gap-2 py-2 sm:grid-cols-2">
        <p tabIndex={-1} className="scroll-mt-24" id={"previous-" + file.file}>Previous · {file.previous}</p>
        <p tabIndex={-1} className="scroll-mt-24" id={"current-" + file.file}>Current · {file.current}</p>
      </div>}
      <ul>{file.checks.map(check => <li key={check.key}>
        <strong>{check.included ? "Included" : "Excluded"} · {check.kind}</strong> · {check.reason}
      </li>)}</ul>
    </section>)}
    {!!digest.items.length && <div className="space-y-2">
      <p>Test one receipt per window while this page stays open. Only your account access is rechecked.
        Your files stay here. Sending requires separate consent and an approved delivery service.</p>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={checked} disabled={busy || issued} onChange={e => consent(e.target.checked)}/>
        Allow an owner-only test receipt for this preview
      </label>
      <Button type="button" disabled={busy || issued || !checked} onClick={issue}>
        {issued ? "Receipt recorded" : busy ? "Checking access…" : "Create test receipt"}
      </Button>
    </div>}
  </section>;
}
