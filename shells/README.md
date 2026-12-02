# Sectium Native Multi-Desktop Shells (`shells/`)

Zero-bloat native C11 multi-desktop & window-management shell boilerplates orchestrated in **StealifyLang** ([`sectium-shells.mts`](sectium-shells.mts)), built on [`common/sectium_shell_kit.h`](common/sectium_shell_kit.h) and the self-contained `B8G_DISPLAY_V1` actor-stream ABI ([`common/sectium_display.h`](common/sectium_display.h), [`common/sectium_display.c`](common/sectium_display.c)).

Every shell compiles natively with **`b8g-cc`** (`-std=c11 -O2 -Wall -Wextra -Werror -mwindows`) into a standalone PE executable with zero external runtime dependencies.

---

## Shell Catalog

| # | Shell ID | Role | UI Pattern |
| :--- | :--- | :--- | :--- |
| 01 | `01-browser-split-shell` | `workspace` | Vertical `Tabgruppen` Browser + Mixed Split View (`DISPLAY_SLEEP`, `CHECKPOINTED`, `AUDIO_LEASE`) |
| 02 | `02-ide-workbench-shell` | `workspace` | Classic IDE Workbench (Activity Bar, Explorer, Editor, Terminal drawer, `B8GDisplayStats`) |
| 03 | `03-tiling-wm-shell` | `wm` | Scriptable Tiling WM (5 workspaces, Master-Stack / Grid / Columns, `+Pane` / `-Pane`, `Freeze Focused`) |
| 04 | `04-command-palette-launcher` | `launcher` | Frameless Fuzzy Command Palette Launcher (`760x480`) |
| 05 | `05-multi-agent-world-shell` | `workspace` | Human + Multi-Agent Open World (`sectium_surface_rebind_mode` 2D Split ↔ 3D Desk) |
| 06 | `06-node-graph-studio-shell` | `workspace` | Node Graph Studio (`PolyBezier` wires + wake-lease toggles) |
| 07 | `07-docking-dashboard-shell` | `workspace` | Mission Control / Telemetry / Proxmox Dashboard (250ms sparklines + Surface State Dock) |
| 08 | `08-tray-popover-widget-shell` | `hud` | Floating System Control Center / Tray HUD (`HWND_TOPMOST` + wake-lease toggles) |

---

## StealifyLang CLI

```powershell
# List all 8 shells
stealify shells/sectium-shells.mts --list

# Verify all C11 sources and self-contained B8G_DISPLAY_V1 headers
stealify shells/sectium-shells.mts --selftest

# Compile all 8 shells into out/shells/*.exe via b8g-cc
stealify shells/sectium-shells.mts --build

# Compile a single shell
stealify shells/sectium-shells.mts --build --shell=03-tiling-wm-shell
```
