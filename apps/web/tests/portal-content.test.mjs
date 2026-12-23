import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());

test('portal configuration validates and round-trips', async () => {
  const { publishedContent, parsePortalContent, portalJson } = await server.ssrLoadModule('/src/portal-content.ts');
  assert.deepEqual(parsePortalContent(JSON.parse(portalJson(publishedContent))), publishedContent);
  const invalid = structuredClone(publishedContent);
  invalid.popular.WAEC.push(invalid.popular.WAEC[0]);
  assert.throws(() => parsePortalContent(invalid), /unique/);
  invalid.popular.WAEC.pop(); invalid.settings.accent = 'invalid';
  assert.throws(() => parsePortalContent(invalid), /colour/);
});

test('portal content controls visible landing sections and service cards', async () => {
  const { publishedContent } = await server.ssrLoadModule('/src/portal-content.ts');
  const { PortalContext } = await server.ssrLoadModule('/src/PortalProvider.tsx');
  const { default: Landing } = await server.ssrLoadModule('/src/landing.tsx');
  const content = structuredClone(publishedContent);
  content.landing.headline = 'A custom headline'; content.landing.showPopular = false;
  content.services.showTokens = false;
  const html = renderToStaticMarkup(createElement(PortalContext.Provider, { value: content }, createElement(Landing, {
    signedIn: false, onStart() {}, onSignIn() {}, onWorkspace() {}, onExam() {}, onPractice() {},
  })));
  assert.ok(html.includes('A custom headline'));
  assert.ok(!html.includes('id="popular-subjects"'));
  assert.ok(!html.includes('#/services/token/NECO'));
  assert.ok(html.includes('#/services/check'));
});

test('control panel opens with section navigation and deployment workflow', async () => {
  const { AdminWorkspace } = await server.ssrLoadModule('/src/ControlPanel.tsx');
  const html = renderToStaticMarkup(createElement(AdminWorkspace, { auth: null, onAuth() {}, catalog: [] }));
  for (const text of ['Admin Control Panel', 'Landing page', 'Exams &amp; subjects', 'Question imports', 'Result services', 'Student dashboard', 'Portal settings', 'Export for deployment']) assert.ok(html.includes(text));
});

test('PIN directory uses the configured visibility and display prices', async () => {
  const { publishedContent, parsePortalContent } = await server.ssrLoadModule('/src/portal-content.ts');
  const { PortalContext } = await server.ssrLoadModule('/src/PortalProvider.tsx');
  const { ExamPinsPage, VtuPage } = await server.ssrLoadModule('/src/ServiceDirectory.tsx');
  const content = structuredClone(publishedContent);
  content.services.tokens.NECO.visible = false; content.services.tokens.WAEC.displayPrice = '2500';
  content.services.showVtu = false;
  assert.deepEqual(parsePortalContent(content), content);
  const pins = renderToStaticMarkup(createElement(PortalContext.Provider, { value: content }, createElement(ExamPinsPage)));
  assert.ok(!pins.includes('#/services/token/NECO'));
  assert.ok(pins.includes('#/services/token/WAEC'));
  // Connected purchases show the live supplier price, so the legacy editor price is not rendered.
  assert.ok(!pins.includes('2,500'));
  assert.ok(pins.includes('Loading price'));
  const vtu = renderToStaticMarkup(createElement(PortalContext.Provider, { value: content }, createElement(VtuPage)));
  assert.ok(vtu.includes('VTU services unavailable'));
});
