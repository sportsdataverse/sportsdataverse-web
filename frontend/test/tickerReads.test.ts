import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { optionalRead } from '../lib/optionalRead.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const parse = (file: string) =>
  ts.createSourceFile(file, fs.readFileSync(path.join(root, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

/** Names called as `await name(...)`, `new Name(...)` or `<Name />` under `node`, in source order. */
function steps(node: ts.Node): string[] {
  const found: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isAwaitExpression(n) && ts.isCallExpression(n.expression)) found.push(`await ${n.expression.expression.getText()}`);
    if (ts.isNewExpression(n)) found.push(`new ${n.expression.getText()}`);
    if (ts.isJsxSelfClosingElement(n)) found.push(`<${n.tagName.getText()}>`);
    n.forEachChild(visit);
  };
  visit(node);
  return found;
}

function defaultExport(source: ts.SourceFile): ts.FunctionDeclaration {
  const fn = source.statements.find(
    (s): s is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(s) && !!s.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
  );
  assert.ok(fn?.body, `${source.fileName} has a default function`);
  return fn;
}

const answerIn = (ms: number) => () => new Promise<string>((resolve) => setTimeout(() => resolve('48.7M+'), ms));
const holdThread = (ms: number) => {
  const until = performance.now() + ms;
  while (performance.now() < until);
};

test('work that holds the thread past the deadline loses an answer that was on its way', async () => {
  let outcome = '';
  const read = optionalRead('Release tags', 60, async () => {
    // two turns of the event loop, as a real request takes
    await answerIn(10)();
    return answerIn(1)();
  }, (o) => { outcome = o; });
  holdThread(200);
  assert.equal(await read, null);
  assert.equal(outcome, 'timeout');
});

// Vercel, 2026-12-26: every timeout of the ticker's reads was on the longest post, whose compile ran
// beside them; a 3,000 ms deadline fired 3,719 to 4,605 ms in.
test('a post waits for the ticker reads before it reads or compiles its text', () => {
  const order = steps(defaultExport(parse('app/(site)/blog/[slug]/page.tsx')));
  const reads = order.indexOf('await tickerReads');
  assert.notEqual(reads, -1, 'the post page awaits tickerReads()');
  for (const work of ['new MDXContent', '<MdxRenderer>']) {
    assert.ok(order.includes(work), `the post page still has ${work}`);
    assert.ok(reads < order.indexOf(work), `tickerReads() is awaited before ${work}`);
  }
});

test('the ticker and the post share one set of reads per render', () => {
  assert.ok(steps(defaultExport(parse('components/site/Ticker.tsx'))).includes('await tickerReads'));
  const shared = fs.readFileSync(path.join(root, 'lib/tickerReads.ts'), 'utf8');
  assert.match(shared, /export const tickerReads = cache\(/, 'without React cache() each caller starts its own reads');
});
