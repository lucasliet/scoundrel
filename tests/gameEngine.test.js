import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_HP } from '../src/constants.js';
import { createDeck } from '../src/engine/deck.js';
import {
  calculateFinalScore,
  canFlee,
  canUseWeaponOn,
  createInitialState,
  dealRoom,
  fleeRoom,
  getWeaponMaxTarget,
  resolveMonster,
  resolvePotion,
  resolveWeapon,
} from '../src/engine/gameEngine.js';

describe('deck creation', () => {
  it('shouldCreate44CardScoundrelDeck_whenInitialized', () => {
    // Given
    const fixedRng = () => 0.42;

    // When
    const deck = createDeck(fixedRng);

    // Then
    assert.equal(deck.length, 44);
    assert.equal(deck.filter((card) => card.type === 'monster').length, 26);
    assert.equal(deck.filter((card) => card.type === 'potion').length, 9);
    assert.equal(deck.filter((card) => card.type === 'weapon').length, 9);
    assert.equal(
      deck.filter((card) => (card.suit === 'hearts' || card.suit === 'diamonds') && card.value > 10).length,
      0,
    );
  });
});

describe('potions', () => {
  it('shouldCapHealthAtMaxHp_whenPotionExceedsMax', () => {
    // Given
    const state = {
      ...createInitialState(() => 0.1),
      hp: 17,
      room: [{ id: 1, suit: 'hearts', value: 8, type: 'potion' }, null, null, null],
      deck: [{ id: 2, suit: 'spades', value: 5, type: 'monster' }],
    };

    // When
    const result = resolvePotion(state, 0);

    // Then
    assert.ok(result);
    assert.equal(result.state.hp, MAX_HP);
    assert.equal(result.event.gained, 3);
    assert.equal(result.event.wasted, false);
    assert.equal(result.state.healedThisRoom, true);
  });

  it('shouldWasteSecondPotion_whenAlreadyHealedInSameRoom', () => {
    // Given
    const state = {
      ...createInitialState(() => 0.1),
      hp: 10,
      healedThisRoom: true,
      room: [{ id: 1, suit: 'hearts', value: 9, type: 'potion' }, null, null, null],
      deck: [{ id: 2, suit: 'spades', value: 5, type: 'monster' }],
    };

    // When
    const result = resolvePotion(state, 0);

    // Then
    assert.ok(result);
    assert.equal(result.state.hp, 10);
    assert.equal(result.event.gained, 0);
    assert.equal(result.event.wasted, true);
  });
});

describe('weapons and combat', () => {
  it('shouldDiscardPreviousWeaponAndSlainMonsters_whenEquippingNewWeapon', () => {
    // Given
    const oldWeapon = { id: 1, suit: 'diamonds', value: 5, type: 'weapon' };
    const slainMonster = { id: 2, suit: 'clubs', value: 9, type: 'monster' };
    const newWeapon = { id: 3, suit: 'diamonds', value: 10, type: 'weapon' };
    const state = {
      ...createInitialState(() => 0.1),
      weapon: { card: oldWeapon, slain: [slainMonster] },
      room: [newWeapon, null, null, null],
      deck: [{ id: 4, suit: 'spades', value: 3, type: 'monster' }],
    };

    // When
    const result = resolveWeapon(state, 0);

    // Then
    assert.ok(result);
    assert.deepEqual(result.state.weapon, { card: newWeapon, slain: [] });
    assert.deepEqual(result.state.discard, [oldWeapon, slainMonster]);
  });

  it('shouldEnforceStrictDescendingWearRule_whenWeaponHasAlreadySlainMonster', () => {
    // Given
    const state = {
      ...createInitialState(() => 0.1),
      weapon: {
        card: { id: 1, suit: 'diamonds', value: 6, type: 'weapon' },
        slain: [{ id: 2, suit: 'spades', value: 8, type: 'monster' }],
      },
    };

    // When
    const canHitWeaker = canUseWeaponOn(state, { value: 7 });
    const canHitEqual = canUseWeaponOn(state, { value: 8 });
    const maxTarget = getWeaponMaxTarget(state);

    // Then
    assert.equal(canHitWeaker, true);
    assert.equal(canHitEqual, false);
    assert.equal(maxTarget, 7);
  });

  it('shouldReduceDamageByWeaponValue_whenAttackingWithWeapon', () => {
    // Given
    const weapon = { id: 1, suit: 'diamonds', value: 6, type: 'weapon' };
    const monster = { id: 2, suit: 'spades', value: 10, type: 'monster' };
    const state = {
      ...createInitialState(() => 0.1),
      hp: 15,
      weapon: { card: weapon, slain: [] },
      room: [monster, null, null, null],
      deck: [{ id: 3, suit: 'clubs', value: 4, type: 'monster' }],
    };

    // When
    const result = resolveMonster(state, 0, true);

    // Then
    assert.ok(result);
    assert.equal(result.event.damage, 4);
    assert.equal(result.event.weaponUsed, true);
    assert.equal(result.state.hp, 11);
    assert.equal(result.state.weapon.slain.length, 1);
  });

  it('shouldTakeFullDamageAndTriggerDefeat_whenFightingBareHandedKillsPlayer', () => {
    // Given
    const boss = { id: 1, suit: 'spades', value: 14, type: 'monster' };
    const state = {
      ...createInitialState(() => 0.1),
      hp: 10,
      room: [boss, null, null, null],
      deck: [{ id: 2, suit: 'clubs', value: 3, type: 'monster' }],
    };

    // When
    const result = resolveMonster(state, 0, false);

    // Then
    assert.ok(result);
    assert.equal(result.event.damage, 14);
    assert.equal(result.event.outcome, 'defeat');
    assert.equal(result.state.hp, 0);
    assert.equal(result.state.gameOver, true);
    assert.equal(result.state.victory, false);
  });
});

describe('fleeing and room progression', () => {
  it('shouldMoveRoomCardsToBottomOfDeckAndBlockConsecutiveFlee_whenFleeingRoom', () => {
    // Given
    const initial = dealRoom(createInitialState(() => 0.5), false).state;
    const originalRoomIds = initial.room.map((card) => card.id);
    const originalDeckBottomId = initial.deck[0].id;

    // When
    const result = fleeRoom(initial);

    // Then
    assert.ok(result);
    assert.equal(result.state.fledLastRoom, true);
    assert.equal(result.state.roomNum, 2);
    assert.equal(canFlee(result.state), false);
    const bottomFourIds = result.state.deck.slice(0, 4).map((card) => card.id);
    assert.deepEqual(new Set(bottomFourIds), new Set(originalRoomIds));
    assert.equal(result.state.deck[4].id, originalDeckBottomId);
  });

  it('shouldDisallowFleeing_whenPlayerAlreadyActedInCurrentRoom', () => {
    // Given
    const state = {
      ...dealRoom(createInitialState(() => 0.2), false).state,
      actionsInRoom: 1,
    };

    // When
    const allowed = canFlee(state);
    const attempt = fleeRoom(state);

    // Then
    assert.equal(allowed, false);
    assert.equal(attempt, null);
  });

  it('shouldCarryFourthCardIntoSlotZero_whenDealingNextRoom', () => {
    // Given
    const carriedCard = { id: 99, suit: 'hearts', value: 6, type: 'potion' };
    const state = {
      ...createInitialState(() => 0.3),
      room: [null, null, carriedCard, null],
      deck: [
        { id: 1, suit: 'spades', value: 2, type: 'monster' },
        { id: 2, suit: 'clubs', value: 3, type: 'monster' },
        { id: 3, suit: 'diamonds', value: 4, type: 'weapon' },
      ],
    };

    // When
    const result = dealRoom(state, true);

    // Then
    assert.equal(result.event.animMode, 'carry');
    assert.equal(result.state.room[0].id, 99);
    assert.equal(result.state.room[1].id, 3);
    assert.equal(result.state.room[2].id, 2);
    assert.equal(result.state.room[3].id, 1);
    assert.equal(result.state.deck.length, 0);
  });
});

describe('final scoring', () => {
  it('shouldAddFinalPotionBonus_whenWinningAtMaxHp', () => {
    // Given
    const state = {
      ...createInitialState(() => 0.1),
      hp: MAX_HP,
      deck: [],
      room: [null, null, null, null],
      lastResolvedCard: { id: 7, suit: 'hearts', value: 9, type: 'potion' },
    };

    // When
    const summary = calculateFinalScore(state, true);

    // Then
    assert.equal(summary.bonusApplied, 9);
    assert.equal(summary.score, 29);
    assert.equal(summary.remainingMonsters, 0);
  });

  it('shouldReturnNegativeSumOfRemainingMonsters_whenDefeated', () => {
    // Given
    const state = {
      ...createInitialState(() => 0.1),
      hp: 0,
      deck: [
        { id: 1, suit: 'spades', value: 12, type: 'monster' },
        { id: 2, suit: 'hearts', value: 5, type: 'potion' },
      ],
      room: [
        { id: 3, suit: 'clubs', value: 8, type: 'monster' },
        null,
        null,
        null,
      ],
    };

    // When
    const summary = calculateFinalScore(state, false);

    // Then
    assert.equal(summary.score, -20);
    assert.equal(summary.remainingMonsters, 2);
  });
});
