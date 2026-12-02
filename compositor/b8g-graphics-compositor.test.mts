/* SPDX-License-Identifier: BSD-3-Clause */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  KittyInkTuiSink,
  SectiumCanvas3dSink,
  SectiumCompositorHost,
  renderSurfaceWebComponentHtml,
} from './b8g-graphics-compositor.mts';

describe('awesome-os/desktop/compositor — #35 b8g-graphics 3D Compositor & Hot-Swappable Sink', () => {
  it('runs 4-pass VisBuf+HZB+ReSTIR+3DGS at >= 60 FPS with deterministic .b8gtrace and zero-drop sink hot-swap', () => {
    const host = new SectiumCompositorHost(new SectiumCanvas3dSink());
    const cmd = host.openCommandSession('ide-devtools-01');

    host.applyCommandMutation(cmd.sessionId, {
      id: 'workspace-main',
      tag: '<b8g-workspace>',
      title: 'Sectium 3D Spatial Desktop',
      x: 40,
      y: 40,
      z: 1,
      width: 640,
      height: 480,
      gaussianSplats: 4096,
    });
    host.applyCommandMutation(cmd.sessionId, {
      id: 'hud-task-manager',
      tag: '<b8g-task-manager>',
      title: 'Phosphor 3D Telemetry',
      x: 700,
      y: 40,
      z: 2,
      width: 280,
      height: 240,
      gaussianSplats: 1024,
    });

    const html = renderSurfaceWebComponentHtml({
      id: 'workspace-main',
      tag: '<b8g-workspace>',
      title: 'Sectium 3D Spatial Desktop',
      x: 40,
      y: 40,
      z: 1,
      width: 640,
      height: 480,
      gaussianSplats: 4096,
    });
    assert.ok(html.startsWith('<b8g-workspace data-surface-id="workspace-main"'));

    // 1. Verify 4-pass 3D render graph & >= 60 FPS deterministic .b8gtrace
    const frame3d = host.renderNextFrame(1024, 768);
    assert.equal(frame3d.channel, 'display');
    assert.equal(frame3d.pureArtOnly, true);
    assert.deepEqual(
      frame3d.passTimings.map((p) => p.pass),
      ['VisBuf', 'HZB', 'ReSTIR', '3DGS'],
    );

    const trace = host.runB8gTraceBenchmark(60, 1024, 768);
    assert.equal(trace.schema, 'b8gtrace-v1');
    assert.equal(trace.boundaryViolations, 0);
    assert.ok(trace.effectiveFps >= 60, `Expected >= 60 FPS, got ${trace.effectiveFps}`);
    assert.equal(trace.deterministicFnv64, frame3d.fnv64Hex);

    // 2. Hot-swap to Kitty-Ink TUI fallback without dropping active command session
    const swapToTui = host.hotSwapSink(new KittyInkTuiSink());
    assert.equal(swapToTui.previous, 'sectium-canvas-3d');
    assert.equal(swapToTui.current, 'kitty-ink-tui');
    assert.equal(swapToTui.activeCommandSessions, 1);
    assert.equal(host.droppedSessions, 0);

    const frameTui = host.renderNextFrame(1024, 768);
    assert.equal(frameTui.sink, 'kitty-ink-tui');
    assert.equal(frameTui.pureArtOnly, true);

    // 3. Hot-swap back to 3D Canvas — command session still alive & frame hash identical
    const swapBack = host.hotSwapSink(new SectiumCanvas3dSink());
    assert.equal(swapBack.current, 'sectium-canvas-3d');
    assert.equal(swapBack.activeCommandSessions, 1);
    assert.equal(host.renderNextFrame(1024, 768).fnv64Hex, frame3d.fnv64Hex);
  });
});
