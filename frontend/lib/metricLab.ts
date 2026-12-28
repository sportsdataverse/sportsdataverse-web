import type { Row } from "./workspaceQuery.ts";
type Value = number | null;
type Vector = Value[];
export type Definition = { formula: string; version: number };

export function saveMetric(
  history: Definition[],
  formula: string,
): Definition[] {
  const version = (history.at(-1)?.version ?? 0) + 1;
  return [...history.slice(-19), { formula, version }];
}

// Expressions operate on bounded columns. No dynamic code or property traversal.
export function evaluateMetric(rows: Row[], formula: string): Vector {
  if (rows.length > 250 || formula.length > 320)
    throw Error("Use at most 250 rows and 320 characters.");
  const tokens = formula.match(/[a-zA-Z_]\w*|\d+(?:\.\d+)?|\S/g) ?? [];
  let cursor = 0;
  function bad(): never {
    throw Error("Check the column names, numbers and function arguments.");
  }
  if (!tokens.length || tokens.length > 96) bad();
  function expect(s: string) {
    if (tokens[cursor++] !== s) bad();
  }
  function constant(v: number) {
    return rows.map(() => v);
  }
  function finite(n: number) {
    return Number.isFinite(n) ? n : null;
  }
  function atom(): Vector {
    const name = tokens[cursor++];
    if (!name) bad();
    if (name === "(") {
      const x = expr();
      expect(")");
      return x;
    }
    if (name === "-") return atom().map((x) => (x === null ? null : -x));
    if (/^\d/.test(name)) return constant(Number(name));
    if (tokens[cursor] !== "(") {
      if (
        !/^[a-zA-Z_]\w*$/.test(name) ||
        !rows.some((r) => Object.hasOwn(r, name))
      )
        bad();
      return rows.map((r) => {
        const x = Object.hasOwn(r, name) ? r[name] : null;
        return typeof x === "number" ? finite(x) : null;
      });
    }
    cursor++;
    const x = expr();
    if (name === "adjust") {
      expect(",");
      const key = tokens[cursor++];
      expect(")");
      if (!rows.some((r) => Object.hasOwn(r, key))) bad();
      return x.map((v, i) => {
        const group = rows[i][key];
        if (v === null || group == null || !Object.hasOwn(rows[i], key))
          return null;
        const peers = x.filter(
          (p, j): p is number => p !== null && rows[j][key] === group,
        );
        return finite(v - peers.reduce((s, p) => s + p, 0) / peers.length);
      });
    }
    if (name === "pct" || name === "z") {
      expect(")");
      const values = x.filter((v): v is number => v !== null);
      const mean = values.reduce((s, v) => s + v, 0) / values.length;
      const sd = Math.sqrt(
        values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length,
      );
      return x.map((v) =>
        v === null
          ? null
          : name === "z"
            ? finite((v - mean) / sd)
            : (100 * values.filter((p) => p <= v).length) / values.length,
      );
    }
    expect(",");
    if (name === "rolling") {
      const n = Number(tokens[cursor++]);
      expect(")");
      if (!Number.isInteger(n) || n < 1 || n > 250) bad();
      return x.map((_, i) => {
        const window = x.slice(Math.max(0, i - n + 1), i + 1);
        return window.length < n || window.includes(null)
          ? null
          : finite(window.reduce<number>((s, p) => s + (p ?? 0), 0) / n);
      });
    }
    const y = expr();
    expect(",");
    const a = expr();
    if (name === "minsample") {
      expect(")");
      return x.map((v, i) =>
        v !== null && y[i] !== null && v >= y[i]! ? a[i] : null,
      );
    }
    expect(",");
    const b = expr();
    expect(")");
    if (name === "ifgt")
      return x.map((v, i) =>
        v === null || y[i] === null ? null : v > y[i]! ? a[i] : b[i],
      );
    if (name === "weighted")
      return x.map((v, i) => {
        const w = y[i],
          other = a[i],
          weight = b[i];
        if (
          v === null ||
          w === null ||
          other === null ||
          weight === null ||
          w < 0 ||
          weight < 0
        )
          return null;
        return finite((v * w + other * weight) / (w + weight));
      });
    return bad();
  }
  function expr(min = 0): Vector {
    let left = atom();
    while (cursor < tokens.length) {
      const op = tokens[cursor];
      const precedence =
        op === "+" || op === "-" ? 1 : op === "*" || op === "/" ? 2 : 0;
      if (precedence <= min) break;
      cursor++;
      const right = expr(precedence);
      left = left.map((a, i) => {
        const b = right[i];
        if (a === null || b === null) return null;
        return finite(
          op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : a / b,
        );
      });
    }
    return left;
  }
  const result = expr();
  if (cursor !== tokens.length) bad();
  return result;
}
