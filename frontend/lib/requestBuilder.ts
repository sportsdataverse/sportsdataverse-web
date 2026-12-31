import { examples, tutorialUrl } from "./publicTutorial.ts";

export const templates = {
  scores: { label: "Three final scores", limit: "3", offset: "0" },
  next: { label: "Next page of scores", limit: "3", offset: "3" },
  single: { label: "One game", limit: "1", offset: "0" },
};

// Only raw, individual path segments belong here. Always use a fixed API origin.
export function encodeSegment(segment: string) {
  if (!segment || segment === "." || segment === ".." || !segment.isWellFormed()) return null;
  return encodeURIComponent(segment).replace(/[!'()*]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase());
}

export function requestBundle(limit: string, offset: string) {
  if (!/^(?:[1-9]|[1-9]\d|100)$/.test(limit) || !/^(?:0|[1-9]\d{0,4})$/.test(offset)) return null;
  const source = tutorialUrl();
  const url = new URL(source);
  url.pathname = "/" + ["v1", "mbb", "schedule"].map(encodeSegment).join("/");
  url.searchParams.set("limit", limit);
  url.searchParams.set("offset", offset);
  return {
    contract: "/data/guide?edition=a840507&operation=mbb-schedule#contract",
    method: "GET", url: url.href,
    snippets: Object.fromEntries(Object.entries(examples).map(([key, code]) => [key, code.replace(source, url.href)])),
  };
}
