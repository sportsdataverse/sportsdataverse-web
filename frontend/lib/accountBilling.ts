/**
 * The /account page's billing history and card, from sdv-db's
 * `GET /v1/me/billing/invoices` and `/payment-method` (sdv-db #336), which read
 * Stripe for the signed-in account's own customer. No next-auth import: tested
 * under node --test.
 */

import { isStripeUrl } from "./billing.ts";
import type { OwnerSend } from "./accountKeys.ts";

export type Invoice = {
  id: string;
  number: string | null;
  created: string;
  status: string | null;
  currency: string;
  amount_due: number;
  amount_paid: number;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
};
export type Card = { type: string; brand: string | null; last4: string | null; exp_month: number | null; exp_year: number | null };
/** null where the read failed: the page says so for that part only */
export type Billing = { invoices: Invoice[] | null; more: boolean; card: Card | null | undefined };

async function read<T>(send: OwnerSend, path: `/v1/me/${string}`): Promise<T | null> {
  try {
    const res = await send("GET", path);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** An invoice as the page needs it, or null when sdv-db sent something else. */
function invoice(v: unknown): Invoice | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id), currency = str(o.currency), created = str(o.created);
  if (!id || !currency || !created) return null;
  return {
    id, currency, created,
    number: str(o.number),
    status: str(o.status),
    amount_due: num(o.amount_due) ?? 0,
    amount_paid: num(o.amount_paid) ?? 0,
    hosted_invoice_url: str(o.hosted_invoice_url),
    invoice_pdf: str(o.invoice_pdf),
  };
}

/** The card, null for none, undefined when the answer is not one (unknown). */
function card(v: unknown): Card | null | undefined {
  if (v === null) return null;
  if (typeof v !== "object" || typeof (v as Card).type !== "string") return undefined;
  const o = v as Record<string, unknown>;
  return { type: o.type as string, brand: str(o.brand), last4: str(o.last4), exp_month: num(o.exp_month), exp_year: num(o.exp_year) };
}

/**
 * Both reads at once; a failed one leaves its part null (card: undefined = unknown).
 * Every field is checked here, so nothing sdv-db sends can throw while rendering.
 */
export async function loadBilling(send: OwnerSend): Promise<Billing> {
  const [inv, pm] = await Promise.all([
    read<{ invoices?: unknown; has_more?: unknown }>(send, "/v1/me/billing/invoices"),
    read<{ payment_method?: unknown }>(send, "/v1/me/billing/payment-method"),
  ]);
  const list = typeof inv === "object" && inv !== null && Array.isArray(inv.invoices) ? inv.invoices : null;
  return {
    invoices: list ? list.map(invoice).filter((i): i is Invoice => i !== null) : null,
    more: typeof inv === "object" && inv !== null && inv.has_more === true,
    card: typeof pm === "object" && pm !== null && "payment_method" in pm ? card(pm.payment_method) : undefined,
  };
}

const BRANDS: Record<string, string> = { amex: "American Express", diners: "Diners Club", mastercard: "Mastercard", unionpay: "UnionPay", visa: "Visa", jcb: "JCB", discover: "Discover" };

/** "Visa ending 4242, expires 12/2030"; null with no card on file. */
export function cardLine(card: Card | null): string | null {
  if (!card) return null;
  const name = (card.brand && (Object.hasOwn(BRANDS, card.brand) ? BRANDS[card.brand] : card.brand)) || (card.type === "card" ? "Card" : card.type.replaceAll("_", " "));
  const end = card.last4 ? ` ending ${card.last4}` : "";
  const exp = card.exp_month && card.exp_year ? `, expires ${String(card.exp_month).padStart(2, "0")}/${card.exp_year}` : "";
  return `${name}${end}${exp}`;
}

/** Amount in a currency's smallest unit. ponytail: assumes two decimals (USD only today). */
export function money(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${String(currency).toUpperCase()}`;
  }
}

/** Only Stripe's own pages become links. */
export const stripeLink = (url: string | null): string | null => (isStripeUrl(url) ? url : null);
