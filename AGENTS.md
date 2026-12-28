# AGENTS.md — Contributor & Agent Guide

This document defines the architecture, conventions, and verification workflow for **Scoundrel — Masmorra de Cartas**.

## 1. Architecture Overview

Zero-dependency static web application written with semantic HTML5, modular CSS, and native ES Modules (`<script type="module">`). No bundler or build step is required.

```text
scoundrel/
├── index.html                  # Semantic layout and native <dialog> modals
├── assets/cards/*.webp         # Optimized dark-fantasy card artwork (see DESIGN.md)
├── styles/
│   ├── tokens.css              # Palette, font, radius, shadow, and z-index tokens
│   ├── base.css                # Reset, dungeon brick wall, overlays, animations, a11y
│   ├── hud.css                 # Top bar, 20-segment HP bar, weapon HUD, flee, ticker
│   ├── board.css               # Velvet playmat, cards, combat popover, lower tray
│   └── modals.css              # Native <dialog> modal styles and responsive rules
├── src/
│   ├── main.js                 # Composition root wiring engine, UI, FX, and audio
│   ├── constants.js            # Game constants, localized labels, card asset lookup
│   ├── engine/
│   │   ├── deck.js             # Pure 44-card deck builder with injectable RNG
│   │   ├── prng.js             # Deterministic Mulberry32 PRNG and ?seed= parser
│   │   └── gameEngine.js       # Pure, DOM-free state transitions and scoring rules
│   ├── webmcp/
│   │   └── scoundrelTools.js   # WebMCP tool definitions & document.modelContext registration
│   ├── audio/
│   │   ├── backgroundMusic.js  # Procedural dark-fantasy music with deck tension scaling
│   │   └── soundFx.js          # Procedural Web Audio API synthesizer
│   ├── fx/
│   │   └── particleFx.js       # On-demand canvas particles/slash FX (DPR-aware)
│   └── ui/
│       ├── cardRenderer.js     # Card face & back DOM builders using WebP assets
│       ├── hudRenderer.js      # HUD update logic
│       ├── modalController.js  # Native <dialog> management + closedby fallback
│       └── feedbackEffects.js  # Ticker, floating popups, flashes, localStorage record
├── tests/
│   ├── backgroundMusic.test.js # Unit tests for music tension, tracks, and tempo
│   ├── gameEngine.test.js      # Headless Node.js unit tests (node:test)
│   └── webmcpTools.test.js     # Unit tests for seeded PRNG and WebMCP tools
├── .agents/
│   └── skills/
│       └── scoundrel-e2e-test/
│           └── SKILL.md        # Mandatory post-change E2E testing runbook
└── .github/workflows/
    └── deploy-pages.yml        # Test, assemble _site/, and deploy to GitHub Pages
```

## 2. Hard Boundaries

- **Pure Engine (`src/engine/`)**: Never access `window`, `document`, `localStorage`, audio, or canvas inside `src/engine/`. All functions return new state objects plus structured event metadata.
- **UI & Side Effects (`src/ui/`, `src/audio/`, `src/fx/`, `src/main.js`)**: Consume engine outputs and translate them into DOM updates, audio cues, and particle effects.
- **Design System (`DESIGN.md`)**: Follow color tokens, typography, spacing, and WebP illustration guidelines in `DESIGN.md`. Do not replace generated `.webp` card illustrations with inline SVGs.

## 3. Coding Conventions

- **Language**: Write all code identifiers, file names, CSS classes, JSDoc comments, and test method names in **English**. Keep player-facing UI strings in **Portuguese (`pt-BR`)**.
- **Comments**:
  - Do not add `//` comments in production code, except brief explanations for genuine bugs, constraints, or browser compatibility fallbacks (for example, Safari `closedby` support in `src/ui/modalController.js`).
  - Add JSDoc (`/** ... */`) with explicit `@param {Type}` and `@returns {Type}` tags on **every** JavaScript function.
- **Design**:
  - Keep modules small and single-responsibility.
  - Prefer early returns over deeply nested conditionals (max 2 nesting levels).
  - Avoid generic names (`data`, `handler`, `manager`, `utils`, `thing`).
  - Inject external dependencies where practical (e.g., `rng` in `createDeck` / `createInitialState`).
  - Use explicit imports; never rely on implicit globals.
- **Modern Web Standards**:
  - Use native `<dialog>` with `.showModal()` and `<form method="dialog">` for modals. Do not add `role="dialog"`, `aria-modal`, or manual focus traps.
  - Never set `display` unconditionally on `dialog`; scope it to `dialog[open]`.
  - Keep `overscroll-behavior: contain` on `dialog:modal` and `dialog::backdrop`.
  - Provide `closedby="any"` for light-dismiss dialogs alongside the pointer-bounds fallback.
  - Always include `width`, `height`, and `decoding="async"` on card `<img>` elements; reserve `fetchpriority="high"` for at most 1–2 visible first-deal images.
  - Never disable pinch-to-zoom (`maximum-scale=1.0, user-scalable=no`).
  - Respect `prefers-reduced-motion` in both CSS and canvas FX.
  - Use native `<button type="button">` for interactive card triggers and controls.

## 4. Testing Conventions

- Tests live in `tests/` and use Node's built-in `node:test` and `node:assert/strict` (Node 22+).
- Structure every test using AAA with `// Given`, `// When`, and `// Then` comments.
- Name test functions in English using `should<ExpectedOutcome>[_when<Condition>]`.
- Keep tests deterministic (inject fixed `rng` functions), fast, and headless.
- **Mandatory post-change E2E verification:** After **any** change to the repository (`index.html`, `styles/`, `src/`, `assets/`, or rules), always execute the full E2E verification runbook defined in [`.agents/skills/scoundrel-e2e-test/SKILL.md`](./.agents/skills/scoundrel-e2e-test/SKILL.md) (skill `scoundrel-e2e-test`) in addition to the unit tests before finishing.

## 5. Git & Commit Conventions

- Create feature branches with the `feature/` prefix.
- Keep commit messages human-authored, concise, and free of attribution trailers or tool references.
- Never commit secrets, temporary build outputs (`_site/`), or unrelated artifacts.

## 6. Verification Commands

Run unit tests (always required):
```sh
node --test tests/*.test.js
```

Run a local static server for E2E and browser verification (ES modules require HTTP, not `file://`):
```sh
python3 -m http.server 4173
```
Then execute every phase of the `scoundrel-e2e-test` skill (`.agents/skills/scoundrel-e2e-test/SKILL.md`).

Verify the GitHub Pages artifact locally:
```sh
rm -rf _site && mkdir -p _site && cp index.html _site/ && cp -r styles src assets _site/
```
(Remove `_site/` afterward so it is not committed.)

## 7. Deployment

`.github/workflows/deploy-pages.yml` runs on pushes to `main` and manual dispatch:
1. Executes `node --test tests/*.test.js` on Node 22.
2. Copies only runtime files (`index.html`, `styles/`, `src/`, `assets/`) into `_site/`.
3. Publishes `_site/` via GitHub Pages **Deploy from Actions**.
