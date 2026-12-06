import { ownerApi } from "@lib/accountApi";
import { cardLine, loadBilling, money, stripeLink } from "@lib/accountBilling";

const STATUS: Record<string, string> = { paid: "Paid", open: "Due", void: "Void", uncollectible: "Uncollectible" };
const fmtDate = (iso: string) =>
  Number.isNaN(Date.parse(iso))
    ? "—"
    : new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * The card on file and the newest invoices, read live from Stripe through
 * sdv-db; streamed into /account (Suspense) so a slow Stripe never holds the page.
 */
export default async function BillingHistory({ owner }: { owner: string }) {
  const b = await loadBilling((method, path, body) => ownerApi({ method, path, owner, body }));
  const card = b.card === undefined ? undefined : cardLine(b.card);
  return (
    <div className="mt-4 space-y-3 text-sm">
      {card === undefined ? (
        <p className="text-muted-foreground">Your card can&apos;t be shown right now.</p>
      ) : (
        <p>{card ? <>Charged to {card}. Change it in billing.</> : "No card on file."}</p>
      )}
      {b.invoices === null ? (
        <p className="text-muted-foreground">Invoices can&apos;t be loaded right now; they&apos;re in billing.</p>
      ) : b.invoices.length === 0 ? (
        <p className="text-muted-foreground">No invoices yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">Invoices, newest first</caption>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="py-1 pr-3 font-normal">Date</th>
                <th scope="col" className="py-1 pr-3 font-normal">Invoice</th>
                <th scope="col" className="py-1 pr-3 font-normal">Amount</th>
                <th scope="col" className="py-1 pr-3 font-normal">Status</th>
                <th scope="col" className="py-1 font-normal">
                  <span className="sr-only">Links</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {b.invoices.map((i) => {
                const view = stripeLink(i.hosted_invoice_url);
                const pdf = stripeLink(i.invoice_pdf);
                return (
                  <tr key={i.id} className="border-t border-border">
                    <td className="py-1 pr-3">{fmtDate(i.created)}</td>
                    <td className="py-1 pr-3">{i.number ?? "—"}</td>
                    <td className="py-1 pr-3">{money(i.status === "paid" ? i.amount_paid : i.amount_due, i.currency)}</td>
                    <td className="py-1 pr-3">{(i.status && STATUS[i.status]) || i.status || "—"}</td>
                    <td className="py-1 space-x-3 whitespace-nowrap">
                      {view ? (
                        <a className="underline" href={view} target="_blank" rel="noopener noreferrer">
                          View<span className="sr-only"> invoice {i.number ?? ""}</span>
                        </a>
                      ) : null}
                      {pdf ? (
                        <a className="underline" href={pdf} target="_blank" rel="noopener noreferrer">
                          PDF<span className="sr-only"> of invoice {i.number ?? ""}</span>
                        </a>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {b.more ? <p className="text-muted-foreground">Older invoices are in billing.</p> : null}
    </div>
  );
}
