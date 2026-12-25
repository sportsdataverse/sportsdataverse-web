import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { X } from "lucide-react";
import type { BookmarkDoc } from "@lib/platform/schemas";

const endpoint = "/api/platform/bookmarks";

async function requestBookmarks(url: string, method: "GET" | "DELETE"): Promise<unknown> {
  const response = await fetch(url, { method });
  if (response.status === 401) throw new Error("Sign in again to access saved queries.");
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success !== true) throw new Error("Please try again.");
  return data.message;
}

function isBookmark(item: unknown): item is BookmarkDoc {
  if (!item || typeof item !== "object") return false;
  const row = item as Partial<BookmarkDoc>;
  return [row._id, row.name, row.tag, row.sql, row.owner, row.created_at].every(value => typeof value === "string") &&
    Array.isArray(row.assets) && row.assets.every(asset => typeof asset === "string");
}

async function listBookmarks(url: string): Promise<BookmarkDoc[]> {
  const items = await requestBookmarks(url, "GET");
  if (!Array.isArray(items) || !items.every(isBookmark)) {
    throw new Error("Unexpected saved queries response.");
  }
  return items;
}

type Props = { onSelect: (bookmark: BookmarkDoc) => void };

export default function ExploreBookmarks({ onSelect }: Props) {
  const { data, error, mutate, isValidating } = useSWR(endpoint, listBookmarks, {
    shouldRetryOnError: false,
  });

  return (
    <>
      {error ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          Could not load saved queries. {error.message}{" "}
          <button className="underline" disabled={isValidating} onClick={() => mutate()}>Retry</button>
        </p>
      ) : null}
      {data?.length ? (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <span className="font-inter text-sm text-muted-foreground">Saved:</span>
          {data.map(bookmark => (
            <SavedQuery
              key={bookmark._id}
              bookmark={bookmark}
              onSelect={onSelect}
              onDeleted={() => mutate(items => items?.filter(item => item._id !== bookmark._id))}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

function SavedQuery({ bookmark, onSelect, onDeleted }: Props & {
  bookmark: BookmarkDoc;
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    setDeleting(true);
    try {
      await requestBookmarks(`${endpoint}?id=${encodeURIComponent(bookmark._id)}`, "DELETE");
      onDeleted();
    } catch (error) {
      toast.error(`Could not delete “${bookmark.name}”`, {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
      <button className="break-all" onClick={() => onSelect(bookmark)} title={`${bookmark.tag} · ${bookmark.assets.length} file(s)`}>
        {bookmark.name}
      </button>
      <button
        onClick={remove}
        disabled={deleting}
        aria-label={`Delete saved query ${bookmark.name}`}
        className="text-muted-foreground hover:text-destructive disabled:opacity-50"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}
