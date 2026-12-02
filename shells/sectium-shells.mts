/* SPDX-License-Identifier: BSD-3-Clause */
/**
 * shells/sectium-shells.mts
 *
 * StealifyLang Native Multi-Desktop & Window-Management Shell Catalog + C11 Builder.
 *
 * Consolidates all 8 zero-bloat Sectium C11 shells (`01-browser-split-shell` ..
 * `08-tray-popover-widget-shell`) over `common/sectium_shell_kit.h` and the
 * `B8G_DISPLAY_V1` actor-stream ABI (`common/sectium_display.{h,c}`).
 *
 * Compiles natively via `b8g-cc.exe` (zero Zig, zero WSL, zero external DLLs)
 * into standalone Win64 PE executables under `out/shells/` (keeping the repo clean).
 *
 * Usage:
 *   stealify shells/sectium-shells.mts --list
 *   stealify shells/sectium-shells.mts --selftest
 *   stealify shells/sectium-shells.mts --build
 *   stealify shells/sectium-shells.mts --build --shell=03-tiling-wm-shell
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  statSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type ShellRole = 'wm' | 'launcher' | 'hud' | 'workspace';

export interface SectiumShellSpec {
  readonly id: string;
  readonly role: ShellRole;
  readonly pattern: string;
  readonly controls: string;
  readonly capabilities: readonly string[];
}

export interface ShellBuildResult {
  readonly id: string;
  readonly ok: boolean;
  readonly outPath: string;
  readonly sizeBytes: number;
  readonly mzValid: boolean;
  readonly sha512Prefix: string;
  readonly elapsedMs: number;
  readonly error: string;
}

export interface BuildOptions {
  readonly ccPath?: string;
  readonly outDir?: string;
  readonly shellId?: string;
}

export const SHELLS_DIR = dirname(fileURLToPath(import.meta.url));
export const COMMON_DIR = join(SHELLS_DIR, 'common');
export const DISPLAY_HEADER = join(COMMON_DIR, 'sectium_display.h');
export const DISPLAY_SRC = join(COMMON_DIR, 'sectium_display.c');
export const SHELL_KIT_HEADER = join(COMMON_DIR, 'sectium_shell_kit.h');
export const DEFAULT_OUT_DIR = resolve(SHELLS_DIR, '..', 'out', 'shells');

export const SECTIUM_SHELLS: readonly SectiumShellSpec[] = [
  {
    id: '01-browser-split-shell',
    role: 'workspace',
    pattern: 'Vertical Tabgruppen Browser + Mixed Split View',
    controls: 'Collapsible sidebar, Split/Single, draggable splitter, Freeze Idle, Audio Lease',
    capabilities: ['DISPLAY_SLEEP', 'CHECKPOINTED', 'AUDIO_LEASE'],
  },
  {
    id: '02-ide-workbench-shell',
    role: 'workspace',
    pattern: 'Classic IDE Workbench',
    controls: 'Activity Bar, File Explorer, multi-tab Editor, Terminal/Output drawer, B8GDisplayStats',
    capabilities: ['DISPLAY_SLEEP', 'B8G_DISPLAY_STATS'],
  },
  {
    id: '03-tiling-wm-shell',
    role: 'wm',
    pattern: 'Scriptable Tiling WM (i3 / Hyprland style)',
    controls: '5 Workspaces (1-5), Master-Stack/Grid/Columns (L), +Pane (N), -Pane, Freeze Focused (F)',
    capabilities: ['MULTI_WORKSPACE', 'TILING_LAYOUT', 'DISPLAY_SLEEP', 'CHECKPOINTED'],
  },
  {
    id: '04-command-palette-launcher',
    role: 'launcher',
    pattern: 'Frameless Fuzzy Command Palette Launcher (760x480)',
    controls: 'Draggable top strip, live fuzzy filter across 12 actions, Up/Down + Enter, Esc close',
    capabilities: ['FRAMELESS', 'FUZZY_LAUNCH'],
  },
  {
    id: '05-multi-agent-world-shell',
    role: 'workspace',
    pattern: 'Human + Multi-Agent Open World (1240x760)',
    controls: 'WASD/Arrows avatar, 3 Agent avatars, chat bar, Pull to 2D Split / Return to 3D Desk',
    capabilities: ['SURFACE_REBIND_MODE', 'MULTI_AGENT'],
  },
  {
    id: '06-node-graph-studio-shell',
    role: 'workspace',
    pattern: 'Node Graph Studio (1240x760)',
    controls: 'Pan-able grid canvas, 5 draggable PolyBezier nodes, inspector with wake-lease toggles',
    capabilities: ['WAKE_LEASE', 'NODE_GRAPH'],
  },
  {
    id: '07-docking-dashboard-shell',
    role: 'workspace',
    pattern: 'Mission Control / Telemetry / Proxmox Dashboard (1240x760)',
    controls: 'All/Active/Sleeping/Frozen filters (1-4), Pause Tick (Space), 4 KPI cards, 250ms sparklines',
    capabilities: ['TELEMETRY', 'SURFACE_STATE_DOCK'],
  },
  {
    id: '08-tray-popover-widget-shell',
    role: 'hud',
    pattern: 'Floating System Control Center / Tray HUD (380x520)',
    controls: 'Frameless HWND_TOPMOST HUD, Audio/Net/Compute lease toggles, 5s..120s timeout slider',
    capabilities: ['FRAMELESS', 'TOPMOST', 'WAKE_LEASE', 'B8G_DISPLAY_STATS'],
  },
];

export function resolveShellSource(id: string): string {
  return join(SHELLS_DIR, id, 'main.c');
}

export function resolveCompilerPath(override?: string): string {
  if (override && existsSync(override)) return override;
  const envCc = process.env.B8G_CC;
  if (envCc && existsSync(envCc)) return envCc;
  const forgeRoot = process.env.AWESOME_OS_FORGE_ROOT;
  const binName = process.platform === 'win32' ? 'b8g-cc.exe' : 'b8g-cc';
  const candidates = [
    ...(forgeRoot ? [join(forgeRoot, 'awesome-os-repositorys', 'compiler', 'out', 'oci', 'bin', binName)] : []),
    resolve(SHELLS_DIR, '..', '..', '..', '..', '..', 'awesome-os-repositorys', 'compiler', 'out', 'oci', 'bin', binName),
    resolve(SHELLS_DIR, '..', '..', 'repositorys', 'compiler', 'out', 'oci', 'bin', binName),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return binName;
}

export function sha512Hex(data: Buffer | string): string {
  return createHash('sha512').update(data).digest('hex');
}

export function hasMzHeader(filePath: string): boolean {
  if (!existsSync(filePath)) return false;
  const fd = openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(2);
    const bytesRead = readSync(fd, buf, 0, 2, 0);
    return bytesRead === 2 && buf[0] === 0x4d && buf[1] === 0x5a;
  } finally {
    closeSync(fd);
  }
}

export function verifyShellSources(): { ok: boolean; errors: string[]; sourceHashes: Record<string, string> } {
  const errors: string[] = [];
  const sourceHashes: Record<string, string> = {};

  for (const req of [DISPLAY_HEADER, DISPLAY_SRC, SHELL_KIT_HEADER]) {
    if (!existsSync(req)) {
      errors.push(`Missing common file: ${req}`);
    }
  }

  if (existsSync(SHELL_KIT_HEADER)) {
    const kit = readFileSync(SHELL_KIT_HEADER, 'utf8');
    if (kit.includes('../../sections/sectium-display/')) {
      errors.push('common/sectium_shell_kit.h still contains legacy ../../sections/sectium-display/ include');
    }
    if (!kit.includes('#include "sectium_display.h"')) {
      errors.push('common/sectium_shell_kit.h does not include local "sectium_display.h"');
    }
  }

  for (const shell of SECTIUM_SHELLS) {
    const src = resolveShellSource(shell.id);
    if (!existsSync(src)) {
      errors.push(`Missing shell source: ${src}`);
      continue;
    }
    const content = readFileSync(src, 'utf8');
    if (!content.includes('sectium_shell_kit.h')) {
      errors.push(`${shell.id}/main.c does not include sectium_shell_kit.h`);
    }
    sourceHashes[shell.id] = sha512Hex(content).slice(0, 16);
  }

  return { ok: errors.length === 0, errors, sourceHashes };
}

export function compileShell(spec: SectiumShellSpec, opts: BuildOptions = {}): ShellBuildResult {
  const start = performance.now();
  const srcPath = resolveShellSource(spec.id);
  const outDir = opts.outDir ?? DEFAULT_OUT_DIR;
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, `${spec.id}.exe`);
  const cc = resolveCompilerPath(opts.ccPath);

  if (!existsSync(srcPath)) {
    return {
      id: spec.id,
      ok: false,
      outPath,
      sizeBytes: 0,
      mzValid: false,
      sha512Prefix: '',
      elapsedMs: Math.round(performance.now() - start),
      error: `Missing source: ${srcPath}`,
    };
  }

  const args = [
    '-std=c11',
    '-O2',
    '-Wall',
    '-Wextra',
    '-Werror',
    '-D_CRT_SECURE_NO_WARNINGS',
    `-I${COMMON_DIR}`,
    srcPath,
    DISPLAY_SRC,
    '-luser32',
    '-lgdi32',
    '-Wl,/subsystem:windows',
    '-o',
    outPath,
  ];

  const result = spawnSync(cc, args, {
    cwd: SHELLS_DIR,
    shell: false,
    encoding: 'utf8',
    stdio: 'pipe',
  });

  const elapsedMs = Math.round(performance.now() - start);

  if (result.error) {
    return {
      id: spec.id,
      ok: false,
      outPath,
      sizeBytes: 0,
      mzValid: false,
      sha512Prefix: '',
      elapsedMs,
      error: result.error.message,
    };
  }

  if (result.status !== 0) {
    const details = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
    return {
      id: spec.id,
      ok: false,
      outPath,
      sizeBytes: 0,
      mzValid: false,
      sha512Prefix: '',
      elapsedMs,
      error: details || `exit code ${String(result.status)}`,
    };
  }

  const sizeBytes = statSync(outPath).size;
  const mzValid = hasMzHeader(outPath);
  const sha512Prefix = sha512Hex(readFileSync(outPath)).slice(0, 16);

  return {
    id: spec.id,
    ok: mzValid,
    outPath,
    sizeBytes,
    mzValid,
    sha512Prefix,
    elapsedMs,
    error: mzValid ? '' : 'Output does not start with MZ PE header',
  };
}

export function compileAllShells(opts: BuildOptions = {}): ShellBuildResult[] {
  const targets = opts.shellId
    ? SECTIUM_SHELLS.filter((s) => s.id === opts.shellId)
    : SECTIUM_SHELLS;
  if (targets.length === 0) {
    throw new Error(`Unknown shell id: ${opts.shellId}`);
  }
  return targets.map((spec) => compileShell(spec, opts));
}

function runCli(): void {
  const args = process.argv.slice(2);
  if (args.includes('--list')) {
    for (const s of SECTIUM_SHELLS) {
      console.log(`${s.id.padEnd(30)} [${s.role.padEnd(9)}] ${s.pattern}`);
    }
    return;
  }

  if (args.includes('--selftest')) {
    const check = verifyShellSources();
    if (!check.ok) {
      for (const e of check.errors) console.error(`[sectium-shells] FAIL: ${e}`);
      process.exit(1);
    }
    console.log(
      `[sectium-shells] PASS: ${SECTIUM_SHELLS.length}/8 C11 shells + common/sectium_display.{h,c} + sectium_shell_kit.h verified`,
    );
    return;
  }

  if (args.includes('--build')) {
    const shellArg = args.find((a) => a.startsWith('--shell='))?.slice('--shell='.length);
    const outArg = args.find((a) => a.startsWith('--out='))?.slice('--out='.length);
    const ccArg = args.find((a) => a.startsWith('--cc='))?.slice('--cc='.length);

    const cc = resolveCompilerPath(ccArg);
    console.log(`[stealify] Building Sectium shells with ${cc}...`);
    const results = compileAllShells({ shellId: shellArg, outDir: outArg, ccPath: ccArg });

    let totalBytes = 0;
    let failed = 0;
    console.log(
      `\n${'Shell Binary'.padEnd(34)} ${'Status'.padEnd(6)} ${'PE'.padEnd(4)} ${'KB'.padStart(8)} ${'Time'.padStart(8)}  SHA512`,
    );
    console.log('-'.repeat(84));
    for (const r of results) {
      if (r.ok) totalBytes += r.sizeBytes;
      else failed++;
      console.log(
        `${`${r.id}.exe`.padEnd(34)} ${(r.ok ? 'OK' : 'FAIL').padEnd(6)} ${(r.mzValid ? 'MZ' : '--').padEnd(4)} ${(r.sizeBytes / 1024).toFixed(1).padStart(8)} ${`${r.elapsedMs}ms`.padStart(8)}  ${r.sha512Prefix}`,
      );
      if (!r.ok && r.error) console.error(`  -> ${r.error}`);
    }
    console.log('-'.repeat(84));
    console.log(
      `Total: ${results.length - failed}/${results.length} built | ${(totalBytes / 1024).toFixed(1)} KB`,
    );
    if (failed > 0) process.exit(1);
    return;
  }

  console.log('Usage: stealify shells/sectium-shells.mts [--list | --selftest | --build [--shell=<id>] [--out=<dir>]]');
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  runCli();
}
