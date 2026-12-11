import type { Metadata } from "next";
import SigninsClient from "./SigninsClient";

export const metadata: Metadata = { title: "Sign-ins" };

export default function PlatformStaffSigninsPage() {
  return <SigninsClient />;
}
