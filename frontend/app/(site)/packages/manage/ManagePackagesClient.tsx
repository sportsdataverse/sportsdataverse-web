"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn, signOut } from "next-auth/react";
import { Pencil, Trash2, Plus } from "lucide-react";
import { LuGithub } from "react-icons/lu";
import { Button } from "@components/ui/button";
import PackageForm from "@components/PackageForm";
import type { PackageInput, PackageDoc } from "@lib/packageSchema";
import { isPubliclyVisible } from "@lib/packageVisibility";

type ManageProps = {
  authorized: boolean;
  signedIn: boolean;
  login: string | null;
  packages: PackageDoc[];
};

export default function ManagePackagesClient({
  authorized,
  signedIn,
  login,
  packages,
}: ManageProps) {
  const router = useRouter();
  const [editing, setEditing] = useState<PackageDoc | null>(null);
  const [adding, setAdding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // --- Auth gate -----------------------------------------------------------
  if (!authorized) {
    return (
      <>
        <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center gap-5 px-6 text-center">
          <h1 className="font-display text-4xl font-bold uppercase tracking-tight">
            Manage Packages
          </h1>
          {signedIn ? (
            <p className="font-inter text-muted-foreground">
              Your GitHub account isn&apos;t an active member of the{" "}
              <span className="font-semibold">sportsdataverse</span> organization,
              so you can&apos;t edit package entries. If you believe this is a
              mistake, ask an org admin to confirm your membership.
            </p>
          ) : (
            <p className="font-inter text-muted-foreground">
              Package entries can be managed by members of the{" "}
              <span className="font-semibold">sportsdataverse</span> GitHub
              organization. Sign in to continue.
            </p>
          )}
          <div className="flex gap-3">
            {signedIn ? (
              <Button variant="outline" onClick={() => signOut()}>
                Sign out
              </Button>
            ) : (
              <Button onClick={() => signIn("github", { callbackUrl: "/packages/manage" })}>
                <LuGithub className="mr-2 h-4 w-4" /> Sign in with GitHub
              </Button>
            )}
          </div>
        </div>
      </>
    );
  }

  // --- Mutations -----------------------------------------------------------
  async function refresh() {
    router.refresh(); // re-run the server page's data fetch
  }

  async function handleSubmit(values: PackageInput) {
    setSubmitting(true);
    setError(null);
    try {
      const isEdit = Boolean(editing?._id);
      const res = await fetch("/api/packages", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isEdit ? { _id: editing!._id, ...values } : values),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Request failed");
      }
      setEditing(null);
      setAdding(false);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(pkg: PackageDoc) {
    if (!window.confirm(`Delete "${pkg.title}"? This cannot be undone.`)) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/packages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _id: pkg._id }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Delete failed");
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  // --- Authorized view -----------------------------------------------------
  return (
    <>
      <div className="mx-auto max-w-4xl px-6 py-24">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-bold uppercase tracking-tight">
              Manage Packages
            </h1>
            <p className="mt-1 font-inter text-sm text-muted-foreground">
              Signed in as <span className="font-semibold">@{login}</span> · any
              sportsdataverse org member can add or edit entries.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!adding && !editing ? (
              <Button onClick={() => setAdding(true)}>
                <Plus className="mr-2 h-4 w-4" /> Add package
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => signOut()}>
              Sign out
            </Button>
          </div>
        </div>

        {error ? (
          <div className="mb-6 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        {(adding || editing) && (
          <div className="mb-8">
            <h2 className="mb-3 font-barlow text-xl font-semibold">
              {editing ? `Edit ${editing.title}` : "Add a new package"}
            </h2>
            <PackageForm
              initial={editing ?? undefined}
              submitting={submitting}
              onSubmit={handleSubmit}
              onCancel={() => {
                setEditing(null);
                setAdding(false);
                setError(null);
              }}
            />
          </div>
        )}

        <div className="space-y-3">
          {packages.length === 0 ? (
            <p className="font-inter text-muted-foreground">
              No packages yet. Add the first one.
            </p>
          ) : (
            packages.map((pkg) => (
              <div
                key={pkg._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card/70 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-barlow text-lg font-semibold">
                      {pkg.repoType === "R" ? `{${pkg.title}}` : pkg.title}
                    </span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-primary">
                      {pkg.sports} · {pkg.repoType}
                    </span>
                    {/* In this collection the only rows the public cannot see are visitor
                        submissions awaiting review, so one rule and one badge: a separate
                        "Hidden" badge would always appear beside this one. */}
                    {!isPubliclyVisible(pkg) ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                        Submitted · not public yet
                      </span>
                    ) : null}
                    {pkg.orgTierRequested ? (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-primary">
                        Org tier
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate font-inter text-sm text-muted-foreground">
                    {pkg.content}
                  </p>
                  {pkg.orgTierRequested ? (
                    <ul className="mt-2 space-y-1 text-xs text-muted-foreground" aria-label="Org tier checklist">
                      {["An OSI license file", "A named maintainer who will stay", "Tests that run", "CI on the default branch"].map((item) => (
                        <li key={item}>
                          <label className="flex items-center gap-2">
                            <input type="checkbox" /> {item}
                          </label>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${pkg.title}`}
                    onClick={() => {
                      setEditing(pkg);
                      setAdding(false);
                      setError(null);
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${pkg.title}`}
                    onClick={() => handleDelete(pkg)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
