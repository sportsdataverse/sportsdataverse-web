import type { Metadata } from "next";
import { requireStaff } from "@lib/platform/auth";
import StaffClient from "./StaffClient";

export const metadata: Metadata = { title: "Staff" };
export const dynamic = "force-dynamic";

export default async function PlatformStaffPage() {
  if (!(await requireStaff())) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-display text-sm font-bold uppercase tracking-wide">Staff only</p>
        <p className="mt-2 text-sm text-muted-foreground">This page needs the staff role.</p>
      </div>
    );
  }
  return <StaffClient />;
}
