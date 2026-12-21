import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/queue-utils.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { batches, sameEdit, nextUpdatedAt } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

test('splits a large queue into API-sized batches without losing edits', () => {
  const items = Array.from({ length: 451 }, (_, i) => i);
  const groups = batches(items);
  assert.deepEqual(groups.map(x => x.length), [200, 200, 51]);
  assert.deepEqual(groups.flat(), items);
  assert.deepEqual(batches([]), []);
  assert.throws(() => batches(items, 0));
});
test('an acknowledgement cannot remove a newer edit', () => {
  const old = { clientUpdatedAt: '2026-01-01T00:00:00.000Z' };
  const newer = { clientUpdatedAt: '2026-01-01T00:00:00.001Z' };
  assert.equal(sameEdit(old, old), true);
  assert.equal(sameEdit(newer, old), false);
  assert.equal(sameEdit(undefined, old), false);
});
test('edits get increasing timestamps even within the same millisecond', () => {
  const first = nextUpdatedAt(1000);
  const second = nextUpdatedAt(1000, first);
  assert.equal(Date.parse(second), 1001);
  assert.equal(Date.parse(nextUpdatedAt(900, second)), 1002);
});
