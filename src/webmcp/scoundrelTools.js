import { MAX_HP, ROOM_SIZE, formatCardDisplayName } from '../constants.js';
import { canFlee, canUseWeaponOn, getWeaponMaxTarget } from '../engine/gameEngine.js';

/**
 * Builds a structured, JSON-serializable snapshot of the current game state for WebMCP consumers.
 * @param {object} state Current game state.
 * @param {number | null} activePopoverSlot Room slot index with an open combat popover, or null.
 * @param {boolean} muted Whether audio is currently muted.
 * @param {string} bestScore Best score text currently displayed.
 * @param {object | null} [musicStatus=null] Optional background music status metadata.
 * @returns {object} Machine-readable game state snapshot.
 */
export function serializeGameState(state, activePopoverSlot, muted, bestScore, musicStatus = null) {
  const maxTarget = getWeaponMaxTarget(state);
  const room = state.room.map((card, slot) => {
    if (!card) {
      return { slot, empty: true };
    }
    return {
      slot,
      empty: false,
      id: card.id,
      suit: card.suit,
      value: card.value,
      type: card.type,
      name: formatCardDisplayName(card),
      canUseWeapon: card.type === 'monster' ? canUseWeaponOn(state, card) : false,
      wasted: card.type === 'potion' ? state.healedThisRoom : false,
    };
  });

  return {
    hp: state.hp,
    maxHp: MAX_HP,
    deckCount: state.deck.length,
    discardCount: state.discard.length,
    roomNum: state.roomNum,
    actionsInRoom: state.actionsInRoom,
    healedThisRoom: state.healedThisRoom,
    canFlee: canFlee(state),
    fledLastRoom: state.fledLastRoom,
    roomsCleared: state.roomsCleared,
    monstersSlain: state.monstersSlain,
    gameOver: state.gameOver,
    victory: state.victory,
    transitioning: state.transitioning,
    activePopoverSlot,
    muted,
    bestScore,
    music: musicStatus,
    weapon: state.weapon
      ? {
          value: state.weapon.card.value,
          suit: state.weapon.card.suit,
          name: formatCardDisplayName(state.weapon.card),
          maxTarget: maxTarget === Infinity ? null : maxTarget,
          unlimited: maxTarget === Infinity,
          slainValues: state.weapon.slain.map((monster) => monster.value),
        }
      : null,
    room,
  };
}

/**
 * Validates and executes the scoundrel_play_card WebMCP tool input.
 * @param {object} input Raw input object forwarded by the browser agent.
 * @param {object} gameApi Host game controller bridge.
 * @returns {object} Action result payload or structured error object.
 */
function executePlayCard(input, gameApi) {
  const slot = input?.slot;
  if (!Number.isInteger(slot) || slot < 0 || slot >= ROOM_SIZE) {
    return { error: `Invalid slot "${slot}". Expected an integer from 0 to ${ROOM_SIZE - 1}.` };
  }

  const state = gameApi.getState();
  if (state.gameOver) {
    return { error: 'Game is already over. Call scoundrel_new_game to start a new run.' };
  }
  if (state.transitioning) {
    return { error: 'Room transition is in progress. Retry shortly.' };
  }

  const card = state.room[slot];
  if (!card) {
    return { error: `Room slot ${slot} is empty.` };
  }

  if (card.type === 'monster' && typeof input?.useWeapon === 'boolean' && input.useWeapon && !canUseWeaponOn(state, card)) {
    return {
      error: `Equipped weapon cannot strike monster value ${card.value}. Call again with useWeapon: false to fight bare-handed.`,
    };
  }

  const useWeapon = card.type === 'monster' ? input?.useWeapon === true && canUseWeaponOn(state, card) : false;
  const actionResult = gameApi.playCard(slot, useWeapon);
  if (!actionResult) {
    return { error: `Could not resolve card in slot ${slot}.` };
  }

  return {
    ok: true,
    playedCard: {
      slot,
      suit: card.suit,
      value: card.value,
      type: card.type,
      name: formatCardDisplayName(card),
    },
    state: gameApi.getSnapshot(),
  };
}

/**
 * Creates the declarative list of Scoundrel WebMCP tool definitions.
 * @param {{ getState: () => object, getSnapshot: () => object, playCard: (slot: number, useWeapon: boolean) => boolean, flee: () => boolean, startNewRun: (seed?: number) => void, toggleMute: () => boolean, openRules: () => void }} gameApi Bridge to live game actions.
 * @returns {Array<object>} Array of WebMCP tool definition objects.
 */
export function createScoundrelTools(gameApi) {
  return [
    {
      name: 'scoundrel_get_state',
      description:
        'Returns the current Scoundrel dungeon state including HP, equipped weapon and wear cap, deck/discard counts, room cards (slots 0 to 3), flee availability, and heal charge.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      annotations: {
        readOnlyHint: true,
      },
      execute() {
        return gameApi.getSnapshot();
      },
    },
    {
      name: 'scoundrel_play_card',
      description:
        'Resolves a card in the active room (slot 0 to 3). For monster cards when armed and eligible, pass useWeapon: true to strike with the weapon or useWeapon: false to fight bare-handed.',
      inputSchema: {
        type: 'object',
        properties: {
          slot: {
            type: 'integer',
            minimum: 0,
            maximum: ROOM_SIZE - 1,
            description: 'Zero-based room slot index containing the card to play.',
          },
          useWeapon: {
            type: 'boolean',
            description: 'Optional flag for monster cards. True uses the equipped weapon if eligible; false fights bare-handed.',
          },
        },
        required: ['slot'],
      },
      execute(input) {
        return executePlayCard(input, gameApi);
      },
    },
    {
      name: 'scoundrel_flee_room',
      description:
        'Flees the current room by moving all 4 room cards to the bottom of the deck and dealing 4 fresh cards. Allowed only before acting in a room and never twice in a row.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      execute() {
        const fled = gameApi.flee();
        if (!fled) {
          return { error: 'Cannot flee right now. Fleeing is blocked after acting in a room or twice in a row.' };
        }
        return { ok: true, state: gameApi.getSnapshot() };
      },
    },
    {
      name: 'scoundrel_new_game',
      description:
        'Restarts the Scoundrel dungeon run from Room #1 with 20 HP and a fresh 44-card deck. Accepts an optional integer seed for deterministic runs.',
      inputSchema: {
        type: 'object',
        properties: {
          seed: {
            type: 'integer',
            description: 'Optional deterministic PRNG seed for reproducible deck shuffling.',
          },
        },
      },
      annotations: {
        consequentialHint: true,
      },
      execute(input) {
        const rawSeed = input?.seed;
        if (rawSeed !== undefined && !Number.isSafeInteger(rawSeed)) {
          return { error: `Invalid seed "${rawSeed}". Expected a safe integer.` };
        }
        gameApi.startNewRun(rawSeed);
        return { ok: true, seed: rawSeed ?? null, state: gameApi.getSnapshot() };
      },
    },
    {
      name: 'scoundrel_toggle_mute',
      description: 'Toggles procedural game audio between muted and unmuted.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      execute() {
        return { ok: true, muted: gameApi.toggleMute() };
      },
    },
    {
      name: 'scoundrel_open_rules',
      description: 'Opens the in-game Scoundrel rules modal dialog.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      execute() {
        gameApi.openRules();
        return { ok: true, open: true };
      },
    },
  ];
}

/**
 * Registers all Scoundrel tools on document.modelContext as a progressive enhancement.
 * Safely no-ops in browsers that do not expose the WebMCP API.
 * @param {object} gameApi Bridge to live game actions.
 * @param {Document} [targetDocument=document] Document object providing modelContext.
 * @returns {{ registered: boolean, toolNames: string[], dispose: () => void }} Registration handle with cleanup.
 */
export function registerScoundrelWebMcp(gameApi, targetDocument = document) {
  const modelContext = targetDocument?.modelContext;
  if (!modelContext || typeof modelContext.registerTool !== 'function') {
    return {
      registered: false,
      toolNames: [],
      dispose() {},
    };
  }

  const controller = new AbortController();
  const tools = createScoundrelTools(gameApi);
  const toolNames = tools.map((tool) => tool.name);

  for (const tool of tools) {
    Promise.resolve(modelContext.registerTool(tool, { signal: controller.signal })).catch(() => {});
  }

  return {
    registered: true,
    toolNames,
    dispose() {
      controller.abort();
    },
  };
}
