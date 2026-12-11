import type { Metadata } from "next";
import BillingClient from "./BillingClient";

export const metadata: Metadata = { title: "Billing" };

export default function PlatformStaffBillingPage() {
  return <BillingClient />;
}
