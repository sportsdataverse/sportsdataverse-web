import type { Metadata } from "next";
import QueriesClient from "./QueriesClient";

export const metadata: Metadata = { title: "Queries" };

export default function PlatformStaffQueriesPage() {
  return <QueriesClient />;
}
