import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());
test('footer includes board, navigation, support and install controls', async () => {
  const { SiteFooter } = await server.ssrLoadModule('/src/SiteFooter.tsx');
  const html = renderToStaticMarkup(createElement(SiteFooter, { onExam() {}, onSection() {} }));
  for (const label of ['Kindness CBT', 'WAEC', 'NECO', 'JAMB', 'Desktop app', 'Mobile app', 'Help centre', 'Privacy &amp; data']) {
    assert.ok(html.includes(label), 'Missing ' + label);
  }
  assert.match(html, /href="#\/bank"/);
  assert.match(html, /aria-label="Quick links"/);
});
