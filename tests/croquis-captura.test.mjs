import test from 'node:test';
import assert from 'node:assert/strict';
import { svgAPngChrome } from '../resources/motor/video-propio/croquis.mjs';

const paginaFalsa = (fallos, error = 'Protocol error (Page.captureScreenshot): Unable to capture screenshot') => {
  const p = { intentos: 0, setViewportSize: async () => {}, setContent: async () => {} };
  p.screenshot = async () => { p.intentos++; if (p.intentos <= fallos) throw new Error(error) };
  return p;
};

test('svgAPngChrome retries a transient Chrome screenshot failure and succeeds', async () => {
  const page = paginaFalsa(2);
  await svgAPngChrome(page, '<svg/>', '/tmp/x.png', 10, 10);
  assert.equal(page.intentos, 3);
});

test('svgAPngChrome gives up after 3 attempts with the original error, and does not retry other errors', async () => {
  const page = paginaFalsa(5);
  await assert.rejects(svgAPngChrome(page, '<svg/>', '/tmp/x.png', 10, 10), /Unable to capture screenshot/);
  assert.equal(page.intentos, 3);
  const otra = paginaFalsa(5, 'ENOSPC: no space left on device');
  await assert.rejects(svgAPngChrome(otra, '<svg/>', '/tmp/x.png', 10, 10), /ENOSPC/);
  assert.equal(otra.intentos, 1);
});
