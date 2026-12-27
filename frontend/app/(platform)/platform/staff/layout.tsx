import { requireStaff } from "@lib/platform/auth";
import AdminTabs from "../admin/AdminTabs";

export const metadata = { title: "Staff" };
export const dynamic = "force-dynamic";

const TABS = [
  { href: "/platform/staff", label: "Accounts" },
  { href: "/platform/staff/signins", label: "Sign-ins" },
  { href: "/platform/staff/billing", label: "Billing" },
  { href: "/platform/staff/feedback", label: "Feedback" },
  { href: "/platform/staff/queries", label: "Queries" },
  { href: "/platform/staff/activation", label: "Activation" },
];

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  if (!(await requireStaff())) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-display text-sm font-bold uppercase tracking-wide">Staff only</p>
        <p className="mt-2 text-sm text-muted-foreground">This page needs the staff role.</p>
      </div>
    );
  }
  return (
    <>
      <AdminTabs tabs={TABS} />
      {children}
    </>
  );
}
