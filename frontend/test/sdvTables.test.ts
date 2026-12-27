import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTable, type TableSpec } from "@sportsdataverse/sdvtables";
import { SdvTable } from "@sportsdataverse/sdvtables/react";
import { resultTable } from "../lib/resultTable.ts";
import { latencySpec, metricRows, metricSpec } from "../lib/reportTables.ts";

function markup<T>(spec: TableSpec<T>, rows: T[]) {
  return renderToStaticMarkup(createElement(SdvTable<T>, { spec, rows, css: "none" }));
}

test("result columns escape labels and values, retain precision and sort numbers numerically", () => {
  assert.equal(resultTable([]), null);
  const values = [
    { "<name>": "<img src=x>", id: "0007", value: 10.000001, detail: { a: 1 } },
    { "<name>": "A", id: "0003", value: 2, detail: null },
  ];
  const { spec, rows } = resultTable(values)!;
  const html = markup(spec, rows);
  assert.match(html, /&lt;name&gt;/);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /0007/);
  assert.match(html, /10\.000001/);
  assert.match(html, /&quot;a&quot;:1/);
  const table = createTable(spec, rows);
  table.setSort("c2", "asc");
  assert.equal(table.rows[0].c1, "0003");
  assert.equal(values[0].id, "0007");
});

test("percentile bars use a fixed scale even when results are filtered", () => {
  const values = [{ Rank: 1, Percentile: 100 }, { Rank: 2, Percentile: 0.6 }];
  const { spec, rows } = resultTable(values, true)!;
  const html = markup(spec, [rows[1]]);
  assert.match(html, /width:0\.6%/);
  assert.match(html, />0\.6</);
  assert.equal(resultTable(values)!.spec.columns[1].kind, "text");
});

test("model sparklines preserve gaps and the last reported value", () => {
  const rows = metricRows([{ metrics: { a: 1 } }, {}, { metrics: { a: 0.25 } }, {}]);
  assert.deepEqual(rows, [{ name: "a", latest: "0.2500", series: [1, null, 0.25, null] }]);
  assert.match(markup(metricSpec, rows), /aria-label="Sparkline/);
  assert.deepEqual(metricRows([]), []);
});

test("latency keeps milliseconds and the same rounded readings", () => {
  const html = markup(latencySpec, [{route_pattern: "/test", p50: 4.51, p95: 88, p99: 102}]);
  for (const reading of ["5 ms", "88 ms", "102 ms"]) assert.ok(html.includes(reading));
});
