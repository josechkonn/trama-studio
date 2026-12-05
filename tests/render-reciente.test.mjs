import assert from 'node:assert/strict';
import {test} from 'node:test';
import {actualizacionDeRender} from '../src/renderReciente.ts';

const render = {videoPath: '/w/video-projects/abc/render-r2-1/video.mp4', revision: 2, width: 1920, height: 1080, fps: 25, duration: 42.2, sizeBytes: 10, exportedAt: '2026-12-04T20:36:02.643Z'};

test('a newer render of the project replaces the delivered video the app still shows', () => {
  const cambio = actualizacionDeRender({videoGenerado: true, renderPath: '/w/video-projects/abc/render-r1-1/video.mp4', videoRevision: 1}, render);
  assert.equal(cambio.renderPath, render.videoPath);
  assert.equal(cambio.videoUrl, `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(render.videoPath)}`);
  assert.equal(cambio.videoRevision, 2);
  assert.equal(cambio.videoMetadata.duration, 42.2);
});

test('the same render, an older one, a preview or a project without delivery change nothing', () => {
  assert.equal(actualizacionDeRender({videoGenerado: true, renderPath: render.videoPath, videoRevision: 2}, render), null);
  assert.equal(actualizacionDeRender({videoGenerado: true, renderPath: '/x.mp4', videoRevision: 3}, render), null);
  assert.equal(actualizacionDeRender({videoGenerado: true, renderPath: '/x.mp4', videoRevision: 1}, {...render, previewOnly: true}), null);
  assert.equal(actualizacionDeRender({videoGenerado: false, renderPath: undefined}, render), null);
  assert.equal(actualizacionDeRender({videoGenerado: true, renderPath: '/x.mp4'}, null), null);
});
