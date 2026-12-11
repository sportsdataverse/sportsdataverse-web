import { Suspense } from "react";
import type { Metadata } from "next";
import AccountClient from "./AccountClient";

export const metadata: Metadata = { title: "Account" };

export default function PlatformStaffAccountPage() {
  return (
    <Suspense>
      <AccountClient />
    </Suspense>
  );
}
