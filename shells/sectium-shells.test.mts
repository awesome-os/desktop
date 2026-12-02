/* SPDX-License-Identifier: BSD-3-Clause */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SECTIUM_SHELLS, verifyShellSources } from './sectium-shells.mts';

describe('awesome-os/desktop/shells — StealifyLang Multi-Desktop Shell Kit', () => {
  it('registers all 8 native C11 Sectium shells across wm, launcher, hud, and workspace roles', () => {
    assert.equal(SECTIUM_SHELLS.length, 8);
    assert.ok(SECTIUM_SHELLS.some((s) => s.id === '03-tiling-wm-shell' && s.role === 'wm'));
    assert.ok(SECTIUM_SHELLS.some((s) => s.id === '04-command-palette-launcher' && s.role === 'launcher'));
    assert.ok(SECTIUM_SHELLS.some((s) => s.id === '08-tray-popover-widget-shell' && s.role === 'hud'));
  });

  it('verifies all 8 C11 sources and self-contained common/sectium_display.{h,c} ABI', () => {
    const result = verifyShellSources();
    assert.deepEqual(result.errors, []);
    assert.equal(result.ok, true);
    assert.equal(Object.keys(result.sourceHashes).length, 8);
  });
});
