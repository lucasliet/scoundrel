---
name: scoundrel-e2e-test
description: >-
  Runs full end-to-end (E2E) verification of the Scoundrel card game covering
  all gameplay interactions, HUD updates, WebP card artwork, native dialogs,
  persistence, and responsive layout. Use this skill after any change to
  HTML, CSS, JavaScript, assets, or game rules before completing a task.
---

# Scoundrel E2E Testing Runbook

Follow this checklist in order after **any** code, style, markup, or asset change in the Scoundrel repository. Stop and fix regressions immediately when any assertion fails.

## Phase 1: Prerequisite Unit Tests

Run the headless engine tests first:

```sh
node --test tests/*.test.js
```

**Pass criterion:** Exit code `0`, all test suites passing with zero failures or skipped tests.

## Phase 2: Start Local Static Server

Native ES modules require HTTP (never open `index.html` via `file://`). Start a temporary server from the repository root:

```sh
python3 -m http.server 4173
```

Run it as a background/daemon process when using a browser tool, and keep the URL at `http://localhost:4173`.

## Agent-Friendly Interfaces (WebMCP, Seed & Selectors)

- **WebMCP (`document.modelContext`):** When the browser supports WebMCP, the page registers 6 tools: `scoundrel_get_state` (`readOnlyHint`), `scoundrel_play_card`, `scoundrel_flee_room`, `scoundrel_new_game` (`consequentialHint`, accepts optional `seed`), `scoundrel_toggle_mute`, and `scoundrel_open_rules`. Use these tools directly when available to avoid fragile DOM scraping, while still inspecting screenshots for visual checks.
- **Deterministic runs (`?seed=<integer>`):** Use these verified seeds to test every mechanic without rerolling manually:
  - `?seed=42` → `2♥`, `8♣`, `2♦`, `3♥` (general smoke test, combat popover, potion heal).
  - `?seed=1` → `3♥`, `2♠`, `J♣` (11), `7♦` (equip weapon, defeat `2♠` with `0 DANO!`, verify `J♣` switches to `data-state="weapon-blocked"` / `LÂMINA CEGA (MÁX 1)`).
  - `?seed=5` → `6♥`, `9♥`, `J♠` (11), `A♣` (14 Boss) (take damage, heal with `6♥`, verify `9♥` becomes `data-state="wasted"` / `SEM EFEITO`; also triggers quick defeat by fighting `A♣` + `J♠` bare-handed).
  - `?seed=11` → `J♣` (11), `10♦` (*A Espada Mais Longa*), `A♣` (14 Boss), `K♣` (13) (legendary sword + boss encounter visual check).
- **Structured DOM hooks:** Room cards expose `data-card-type`, `data-card-suit`, `data-card-value`, `data-state` (`ready`, `wasted`, or `weapon-blocked`), `data-wasted`, and `data-weapon-blocked` on `.card-trigger`. Combat popover buttons expose `data-action="weapon"`, `data-action="bare"`, and `data-action="cancel"`.

## Phase 3: Initial Load & Visual Integrity (`1280x720`)

Open `http://localhost:4173` at desktop viewport (`1280x720`).

1. **Console & assets:**
   - Confirm zero JavaScript runtime errors, zero syntax/module-import errors, and zero local `404` responses (including `favicon.ico`, `styles/*.css`, `src/**/*.js`, and `assets/cards/*.webp`).
   - Note: External `https://fonts.googleapis.com/css2` requests may fail in offline environments; report them clearly without treating them as an app defect.
2. **Initial HUD state:**
   - `VIDA` displays `20/20` with all 20 emerald (`.high`) segments filled and `VIDA BAIXA!` hidden.
   - `ARMA EQUIPADA` displays `SEM ARMA` / `MÃOS LIMPAS`.
   - `BARALHO` in HUD and lower deck pill both display `40`.
   - `#btn-flee` is enabled and displays `FUGIR`.
   - `SALA #1` shows 3 unfilled `♦` pips; `LIMPA!` badge is hidden.
   - `CURA` displays `1/1` in emerald.
   - Event ticker displays the welcome message.
3. **Playmat & WebP card artwork:**
   - Inspect all 4 dealt cards visually (capture a screenshot): confirm each `.webp` illustration blends cleanly against the `#f5efe0` parchment face with **no visible darker rectangular seam**.
   - Verify top-left and inverted bottom-right rank/suit indices and bottom stat badges (`N ATQ`, `CHEFE • 14 ATQ`, `+N VIDA`) are legible and never overlap destructively.
   - Confirm the deck pile renders `card-back.webp` layers, `EQUIPAMENTO & ABATES` shows `SEM ARMA`, and `DESCARTE` shows `0`.

## Phase 4: Utility Controls & Native `<dialog>` Modals

1. **Dynamic music phase attributes:**
   - Confirm `#app` exposes `data-music-phase="calm"` and `data-music-tension="0"` on initial load (`44` cards remaining).
2. **Audio toggle (`#btn-mute`):**
   - Click `#btn-mute` → label becomes `🔇 MUDO` and `aria-pressed="true"`.
   - Click again → label returns to `🔊 SOM` and `aria-pressed="false"`.
3. **Rules dialog (`#btn-rules`):**
   - Click `?` → `<dialog id="rules-modal">` opens over a blurred backdrop, scrolled to the **very top** with `📜 REGRAS DE SCOUNDREL` clearly visible.
   - Press `Escape` → dialog closes cleanly.
   - Re-open `?` and click `ENTENDI, VOLTAR À MASMORRA` → dialog closes via `<form method="dialog">`.
   - Re-open `?` and click outside the dialog box on the backdrop → dialog light-dismisses cleanly.
4. **Restart (`#btn-restart`):**
   - After modifying room state (in Phase 5 or via flee), click `↻` → state resets to `SALA #1`, `20/20`, `BARALHO: 40`, `DESCARTE: 0`, `SEM ARMA`, `CURA: 1/1`, `FUGIR` enabled.

## Phase 5: Core Gameplay Interactions

Use the deterministic `?seed=` URLs below (or call `scoundrel_new_game` with `{ seed }`) so every scenario runs without manual rerolling. When using DOM automation, target `[data-slot="<n>"] .card-trigger` and popover `[data-action="..."]` buttons.

1. **Flee (`#btn-flee` / `scoundrel_flee_room`) — `?seed=42`:**
   - Load `http://localhost:4173/?seed=42` (`2♥`, `8♣`, `2♦`, `3♥`).
   - On the untouched room, click `FUGIR` (or call `scoundrel_flee_room`) → room advances (`SALA #1` → `SALA #2`), 4 fresh cards are dealt, deck count stays `40`, and `#btn-flee` becomes disabled with label `BLOQUEADO`.
   - Reload `http://localhost:4173/?seed=42`, resolve `[data-slot="0"] .card-trigger` (`2♥`) → confirm `#btn-flee` immediately disables (`BLOQUEADO`).
2. **Weapons (`♦`), Combat Popover & Wear Rule — `?seed=1`:**
   - Load `http://localhost:4173/?seed=1` (`3♥`, `2♠`, `J♣`, `7♦`).
   - Click `[data-slot="3"] .card-trigger` (`data-card-type="weapon"`, `data-card-value="7"`) → HUD updates to `ESPADA 7` / `QUALQUER INIMIGO`, card appears in `EQUIPAMENTO & ABATES`, ticker confirms equip.
   - Click `[data-slot="1"] .card-trigger` (`2♠`) → `.combat-popover` opens with `button[data-action="weapon"]`, `button[data-action="bare"]`, and `button[data-action="cancel"]`.
   - Click `button[data-action="cancel"]` → popover closes without resolving the card.
   - Re-open the popover on slot `1` and press `Escape` → popover closes without resolving the card.
   - Re-open and click `button[data-action="weapon"]` (or call `scoundrel_play_card` with `{ slot: 1, useWeapon: true }`) → `2♠` stacks over `7♦`, damage is `0`, HUD cap updates to `MÁX: 1`, and ticker reports `0 DANO!`.
   - Inspect `[data-slot="2"] .card-trigger` (`J♣`, value `11`) → confirm `data-state="weapon-blocked"`, `data-weapon-blocked="true"`, and badge `LÂMINA CEGA (MÁX 1)`. Click it → fights bare-handed directly (no popover), `VIDA` drops to `9/20` (amber `.mid`), and `J♣` moves to `DESCARTE`.
3. **Legendary Weapon & Boss Encounter — `?seed=11`:**
   - Load `http://localhost:4173/?seed=11` (`J♣`, `10♦`, `A♣`, `K♣`).
   - Confirm `[data-slot="1"] .card-trigger` (`10♦`) has `.legendary-card` glow and `[data-slot="2"] .card-trigger` (`A♣`) displays `CHEFE • 14 ATQ` with `.boss-card` glow.
   - Equip `10♦` → HUD displays `ESPADA LONGA 10` / `QUALQUER INIMIGO`.
   - Resolve `A♣` with `button[data-action="weapon"]` → takes `4` damage (`20/20` → `16/20`, emerald `.high`), cap updates to `MÁX: 13`.
4. **Potions (`♥`), Wasted 2nd Potion & Bare-Handed HP Tiers — `?seed=5`:**
   - Load `http://localhost:4173/?seed=5` (`6♥`, `9♥`, `J♠`, `A♣`).
   - Click `[data-slot="2"] .card-trigger` (`J♠`, bare-handed) → `VIDA` drops `20/20` → `9/20` (amber `.mid`).
   - Click `[data-slot="0"] .card-trigger` (`6♥`) → `VIDA` rises `9/20` → `15/20` (emerald `.high`), `CURA` becomes `USADA`, popup shows `+6 VIDA!`.
   - Inspect `[data-slot="1"] .card-trigger` (`9♥`) → confirm `data-state="wasted"`, `data-wasted="true"`, top badge `SEM EFEITO`, and bottom badge `0 VIDA`.
   - Click `[data-slot="1"] .card-trigger` → `VIDA` remains `15/20`, card moves to `DESCARTE`, popup shows `DESPERDIÇADA!`, and ticker warns only 1 heal per room is allowed.
5. **Room Carryover — `?seed=5` (continuing from step 4):**
   - After resolving 3 cards (`J♠`, `6♥`, `9♥`), verify `LIMPA!` transition badge appears briefly, the surviving 4th card (`A♣`) moves to `[data-slot="0"]`, 3 new cards deal into slots `1–3`, `SALA #` increments to `#2`, `CURA` resets to `1/1`, and all 3 `♦` pips reset to unfilled.
   - For low-HP tier verification (`1–5` red `.low` + pulsing `VIDA BAIXA!`), load `http://localhost:4173/?seed=5` and fight `A♣` (`slot 3`) bare-handed (`20/20` → `6/20` amber); or on `?seed=11` after equipping/taking damage until `1–5` HP.

## Phase 6: End-Game Modal & Record Persistence (`?seed=5`)

1. Load `http://localhost:4173/?seed=5` (`6♥`, `9♥`, `J♠`, `A♣`).
2. Click `[data-slot="3"] .card-trigger` (`A♣`, `14` dmg → `6/20`), then click `[data-slot="2"] .card-trigger` (`J♠`, `11` dmg → `0/20` defeat).
3. Confirm `<dialog id="end-modal">` opens showing:
   - Title `💀 VOCÊ FOI DERROTADO`.
   - Non-empty subtitle, `PONTUAÇÃO FINAL`, `SALAS LIMPAS`, `MONSTROS ABATIDOS`, and `VIDA RESTANTE` (`0/20`).
4. Verify `RECORDE` updates in the top bar and `localStorage.getItem('scoundrel_best_score_v1')` stores the score.
5. Reload `http://localhost:4173/?seed=5` and confirm `RECORDE` persists from `localStorage`. (Clear `scoundrel_best_score_v1` only if you want to leave the test browser clean afterward.)
6. On the end-game modal (re-trigger if reloaded), click `JOGAR NOVAMENTE` → modal closes and a fresh `SALA #1` run starts cleanly.

## Phase 7: Responsive Mobile Check (`390x844`)

Resize the viewport to `390x844` and capture a screenshot:

- Confirm zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
- Confirm HUD Row 1 stacks into 1 column and HUD Row 2 reflows into a `2x2` grid.
- Confirm the 4 room cards arrange into a clean `2x2` grid with legible badges and corner indices.
- Confirm the lower tray (deck, weapon stack, discard) fits cleanly inside the playmat without clipping.

## Phase 8: Cleanup & Report

1. Stop the temporary `python3 -m http.server 4173` process.
2. Summarize pass/fail status for Phases 1–7, listing any console errors, visual defects, or gameplay regressions found and fixed.
