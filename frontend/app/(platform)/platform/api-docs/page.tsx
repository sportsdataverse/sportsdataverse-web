import type { Metadata } from "next";
import ApiDocsClient from "@components/api-docs/ApiDocsClient";

export const metadata: Metadata = { title: "API docs" };

export default function ApiDocsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="mb-0">
        <h1 className="font-display text-2xl font-bold tracking-tight">API docs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The full Data API reference for org members: every route, internal ones included.
          Customers see the public reference on /api-docs.
        </p>
      </div>
      <ApiDocsClient internal />
    </div>
  );
}
