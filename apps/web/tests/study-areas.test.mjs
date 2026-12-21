import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/study-areas.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { subjectsForArea, hasStudyAreas, readStudyArea, rememberStudyArea } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

const subjects = [
  { code: 'ENG', tracks: ['GENERAL'] }, { code: 'PHY', tracks: ['SCIENCE'] },
  { code: 'TDR', tracks: ['SCIENCE', 'TECHNICAL'] }, { code: 'ACC', tracks: ['COMMERCE'] },
  { code: 'CUSTOM', tracks: [] },
];
test('areas include shared subjects and preserve multi-area subjects', () => {
  assert.deepEqual(subjectsForArea(subjects, 'SCIENCE').map(s => s.code), ['ENG', 'PHY', 'TDR']);
  assert.deepEqual(subjectsForArea(subjects, 'TECHNICAL').map(s => s.code), ['ENG', 'TDR']);
  assert.deepEqual(subjectsForArea(subjects, 'OTHER').map(s => s.code), ['ENG', 'CUSTOM']);
  assert.equal(subjectsForArea(subjects, 'ALL').length, 5);
  assert.deepEqual(subjectsForArea(subjects, ''), []);
  assert.equal(hasStudyAreas('JAMB'), false);
  assert.equal(hasStudyAreas('NECO'), true);
});
test('remembers each board separately and tolerates unavailable storage', () => {
  const values = new Map();
  globalThis.localStorage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  rememberStudyArea('WAEC', 'ARTS');
  assert.equal(readStudyArea('WAEC'), 'ARTS');
  assert.equal(readStudyArea('NECO'), '');
  globalThis.localStorage = { getItem() { throw new Error('unavailable'); }, setItem() { throw new Error('unavailable'); } };
  assert.equal(readStudyArea('WAEC'), '');
  rememberStudyArea('WAEC', 'SCIENCE');
});
