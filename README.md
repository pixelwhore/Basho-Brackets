# Basho Brackets

Basho Brackets is a beginner-friendly desktop app for local and regional sumo tournament organizers. This repository is scaffolded for a TypeScript-first, React, and Tauri stack with a modular structure that keeps tournament logic, storage, and UI separate.

## v1 focus

- Create and edit a tournament
- Manage competitors
- Import competitors from CSV or Excel
- Adjust seeding order
- Generate and run double-elimination brackets
- Save and reopen tournaments locally

## Why this architecture

The first version optimizes for simplicity:

- React handles the GUI
- Tauri packages the app for macOS and Windows
- Tournament state and helpers live in small TypeScript modules
- Local JSON persistence keeps setup simple and avoids database complexity in v1
- Bracket generation is isolated behind an adapter so we can swap or refine the engine later

## Project structure

```text
src/
  app/                  App shell and composition
  components/           Reusable small UI pieces
  domain/               Types and pure domain logic
  features/
    brackets/           Bracket generation and display
    competitors/        Competitor management and seeding
    standings/          Placement and standings views
    tournaments/        Tournament metadata and file flow
  lib/                  Storage and environment adapters
  styles/               Global styles
src-tauri/
  src/                  Native Tauri entrypoint
```

## Prerequisites

Install these before running the app:

1. Node.js 20+
2. Rust toolchain via `rustup`
3. Tauri prerequisites for your OS

Official setup guides:

- Tauri prerequisites: https://tauri.app/start/prerequisites/
- Node.js: https://nodejs.org/
- Rust: https://www.rust-lang.org/tools/install

## Install

```bash
npm install
```

This repo is currently pinned to local Basho forks of `brackets-model`, `brackets-manager`, and `brackets-viewer` in `forks/` so triple-elimination support can be developed and tested in-place.

If you installed Node with `nvm` and Rust with `rustup`, open a new terminal before running commands so your shell picks up the updated `PATH`.

## Run in the browser during UI development

```bash
npm run dev
```

## Run as a desktop app

```bash
npm run tauri dev
```

## Build desktop bundles

```bash
npm run tauri build
```

## Current scaffold status

Implemented:

- Tournament metadata form
- Competitor add, edit, remove
- CSV/XLSX competitor import
- Bundled Excel import template
- Auto-seed and manual seed adjustment
- Explicit save flow with folder selection and file naming
- Real double-elimination bracket generation with `brackets-manager`
- Native triple-elimination bracket generation through the local Basho forks of `brackets-model`, `brackets-manager`, and `brackets-viewer`
- Automatic BYE placement for odd or non-power-of-two competitor counts
- Match result entry with automatic advancement through winners and losers brackets
- Live placement tracking during the tournament
- Final placements when the bracket is complete
- Full bracket visualization using `brackets-viewer`
- Presentation view for a second monitor while the main app is running
- macOS desktop bundle verification with Tauri

Still needed for full v1:

- Editable scores beyond simple winner entry
- Windows packaging verification
- Better validation around roster edits after a bracket has started

## Competitor import

The roster panel supports importing competitors from `.csv`, `.xlsx`, and `.xls` files.

Expected columns:

- `Name`
- `Club`
- `Rank`

You can download the included template from the app or use the bundled file directly at `public/templates/competitor-import-template.xlsx`.

## Notes for contributors

- Keep components small and readable
- Prefer plain TypeScript objects and pure helpers
- Avoid large UI dependencies unless they clearly reduce complexity
- Preserve the modular boundary between domain logic, storage, and UI
