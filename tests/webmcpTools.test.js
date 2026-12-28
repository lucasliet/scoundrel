import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, dealRoom } from '../src/engine/gameEngine.js';
import { createSeededRng, parseSeedFromSearch } from '../src/engine/prng.js';
import {
  createScoundrelTools,
  registerScoundrelWebMcp,
  serializeGameState,
} from '../src/webmcp/scoundrelTools.js';

/**
 * Builds an in-memory fake game API backed by a pure engine state for testing WebMCP tools.
 * @param {object} initialState Starting Scoundrel state.
 * @returns {{ api: object, calls: Array<object> }} Fake bridge and recorded calls.
 */
function createFakeGameApi(initialState) {
  let currentState = initialState;
  let muted = false;
  const calls = [];

  const api = {
    getState: () => currentState,
    getSnapshot: () => serializeGameState(currentState, null, muted, '12'),
    playCard: (slot, useWeapon) => {
      calls.push({ action: 'playCard', slot, useWeapon });
      return true;
    },
    flee: () => {
      calls.push({ action: 'flee' });
      return currentState.actionsInRoom === 0 && !currentState.fledLastRoom;
    },
    startNewRun: (seed) => {
      calls.push({ action: 'startNewRun', seed });
      currentState = dealRoom(createInitialState(createSeededRng(seed ?? 1)), false).state;
    },
    toggleMute: () => {
      muted = !muted;
      calls.push({ action: 'toggleMute', muted });
      return muted;
    },
    openRules: () => {
      calls.push({ action: 'openRules' });
    },
  };

  return { api, calls };
}

describe('seeded PRNG', () => {
  it('shouldProduceIdenticalSequences_whenUsingSameSeed', () => {
    // Given
    const firstRng = createSeededRng(1337);
    const secondRng = createSeededRng(1337);

    // When
    const firstSample = [firstRng(), firstRng(), firstRng()];
    const secondSample = [secondRng(), secondRng(), secondRng()];

    // Then
    assert.deepEqual(firstSample, secondSample);
  });

  it('shouldParseValidIntegerSeed_whenQueryParamPresent', () => {
    // Given
    const validSearch = '?seed=42';
    const invalidSearch = '?seed=abc';
    const emptySearch = '';

    // When
    const parsedValid = parseSeedFromSearch(validSearch);
    const parsedInvalid = parseSeedFromSearch(invalidSearch);
    const parsedEmpty = parseSeedFromSearch(emptySearch);

    // Then
    assert.equal(parsedValid, 42);
    assert.equal(parsedInvalid, null);
    assert.equal(parsedEmpty, null);
  });
});

describe('WebMCP tool definitions', () => {
  it('shouldSerializeRoomAndWeaponState_whenGettingStateSnapshot', () => {
    // Given
    const state = {
      ...dealRoom(createInitialState(createSeededRng(7)), false).state,
      weapon: {
        card: { id: 1, suit: 'diamonds', value: 6, type: 'weapon' },
        slain: [{ id: 2, suit: 'spades', value: 8, type: 'monster' }],
      },
    };
    const { api } = createFakeGameApi(state);
    const tools = createScoundrelTools(api);
    const getStateTool = tools.find((tool) => tool.name === 'scoundrel_get_state');

    // When
    const snapshot = getStateTool.execute({});

    // Then
    assert.equal(getStateTool.annotations.readOnlyHint, true);
    assert.equal(snapshot.hp, 20);
    assert.equal(snapshot.room.length, 4);
    assert.equal(snapshot.weapon.maxTarget, 7);
    assert.equal(snapshot.bestScore, '12');
  });

  it('shouldReturnStructuredError_whenPlayCardReceivesInvalidOrEmptySlot', () => {
    // Given
    const state = {
      ...createInitialState(createSeededRng(1)),
      room: [null, null, null, null],
    };
    const { api } = createFakeGameApi(state);
    const playTool = createScoundrelTools(api).find((tool) => tool.name === 'scoundrel_play_card');

    // When
    const outOfRange = playTool.execute({ slot: 9 });
    const emptySlot = playTool.execute({ slot: 0 });

    // Then
    assert.match(outOfRange.error, /Invalid slot/);
    assert.match(emptySlot.error, /empty/);
  });

  it('shouldRejectIneligibleWeaponStrike_whenMonsterValueMeetsOrExceedsLastSlain', () => {
    // Given
    const state = {
      ...createInitialState(createSeededRng(1)),
      weapon: {
        card: { id: 1, suit: 'diamonds', value: 6, type: 'weapon' },
        slain: [{ id: 2, suit: 'spades', value: 7, type: 'monster' }],
      },
      room: [{ id: 3, suit: 'clubs', value: 7, type: 'monster' }, null, null, null],
    };
    const { api, calls } = createFakeGameApi(state);
    const playTool = createScoundrelTools(api).find((tool) => tool.name === 'scoundrel_play_card');

    // When
    const result = playTool.execute({ slot: 0, useWeapon: true });

    // Then
    assert.match(result.error, /cannot strike monster value 7/);
    assert.equal(calls.length, 0);
  });

  it('shouldStartSeededRunAndValidateSeed_whenCallingNewGameTool', () => {
    // Given
    const { api, calls } = createFakeGameApi(dealRoom(createInitialState(createSeededRng(1)), false).state);
    const newGameTool = createScoundrelTools(api).find((tool) => tool.name === 'scoundrel_new_game');

    // When
    const badSeed = newGameTool.execute({ seed: 3.14 });
    const okResult = newGameTool.execute({ seed: 99 });

    // Then
    assert.match(badSeed.error, /Invalid seed/);
    assert.equal(okResult.ok, true);
    assert.equal(okResult.seed, 99);
    assert.deepEqual(calls[0], { action: 'startNewRun', seed: 99 });
    assert.equal(newGameTool.annotations.consequentialHint, true);
  });
});

describe('WebMCP registration lifecycle', () => {
  it('shouldNoOpGracefully_whenModelContextIsUnavailable', () => {
    // Given
    const { api } = createFakeGameApi(createInitialState(createSeededRng(1)));
    const fakeDocument = {};

    // When
    const handle = registerScoundrelWebMcp(api, fakeDocument);

    // Then
    assert.equal(handle.registered, false);
    assert.deepEqual(handle.toolNames, []);
    assert.doesNotThrow(() => handle.dispose());
  });

  it('shouldRegisterAllToolsAndAbortOnDispose_whenModelContextIsAvailable', () => {
    // Given
    const { api } = createFakeGameApi(createInitialState(createSeededRng(1)));
    const registered = [];
    const fakeDocument = {
      modelContext: {
        registerTool(tool, options) {
          registered.push({ name: tool.name, signal: options.signal });
          return Promise.resolve();
        },
      },
    };

    // When
    const handle = registerScoundrelWebMcp(api, fakeDocument);
    const activeBeforeDispose = registered.every((entry) => !entry.signal.aborted);
    handle.dispose();
    const abortedAfterDispose = registered.every((entry) => entry.signal.aborted);

    // Then
    assert.equal(handle.registered, true);
    assert.equal(registered.length, 6);
    assert.equal(activeBeforeDispose, true);
    assert.equal(abortedAfterDispose, true);
  });
});
