import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());

test('popular subject cards use the supplied exam board logos', async () => {
  const { default: Landing } = await server.ssrLoadModule('/src/landing.tsx');
  const html = renderToStaticMarkup(createElement(Landing, {
    signedIn: false, onStart() {}, onSignIn() {}, onWorkspace() {}, onExam() {}, onPractice() {},
  }));
  const section = html.split('id="popular-subjects"')[1].split('</section>')[0];
  for (const board of ['jamb', 'waec', 'neco']) assert.ok(section.includes('/images/results/' + board + '-logo.png'));
});

test('landing highlights link to three token services and result checking', async () => {
  const { ServiceHighlights } = await server.ssrLoadModule('/src/ResultServices.tsx');
  const html = renderToStaticMarkup(createElement(ServiceHighlights));
  for (const board of ['NECO', 'WAEC', 'NABTEB']) {
    assert.ok(html.includes(board + ' result checking token'));
    assert.ok(html.includes('#/services/token/' + board));
  }
  assert.ok(html.includes('#/services/check'));
});

test('result checking offers all five boards and shows supplied card samples', async () => {
  const { ResultServicesPage } = await server.ssrLoadModule('/src/ResultServices.tsx');
  const choices = renderToStaticMarkup(createElement(ResultServicesPage, { parts: ['services', 'check'] }));
  for (const board of ['WAEC', 'NECO', 'NABTEB', 'JAMB', 'NBAIS']) assert.ok(choices.includes('#/services/check/' + board));
  for (const board of ['waec', 'neco', 'nabteb', 'nbais']) assert.ok(choices.includes('/images/results/' + board + '-card.png'));
  assert.ok(choices.includes('/images/results/jamb-logo.png'));
  const token = renderToStaticMarkup(createElement(ResultServicesPage, { parts: ['services', 'token', 'NECO'] }));
  assert.ok(token.includes('View the current K-Tech price and stock'));
  assert.ok(token.includes('https://results.neco.gov.ng/'));
});
