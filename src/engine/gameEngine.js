import { ACTIONS_PER_ROOM, MAX_HP, ROOM_SIZE } from '../constants.js';
import { createDeck } from './deck.js';

/**
 * Creates a fresh game state before the first room is dealt.
 * @param {() => number} [rng=Math.random] Injectable random source for deterministic deck creation.
 * @returns {object} Initial Scoundrel game state.
 */
export function createInitialState(rng = Math.random) {
  return {
    deck: createDeck(rng),
    room: [null, null, null, null],
    discard: [],
    hp: MAX_HP,
    weapon: null,
    roomNum: 1,
    actionsInRoom: 0,
    fledLastRoom: false,
    healedThisRoom: false,
    roomsCleared: 0,
    monstersSlain: 0,
    lastResolvedCard: null,
    gameOver: false,
    victory: false,
    transitioning: false,
  };
}

/**
 * Deals up to four cards into the room, optionally keeping the last remaining card in slot 0.
 * @param {object} state Current game state.
 * @param {boolean} isCarryover Whether to preserve the remaining room card in slot 0.
 * @returns {{ state: object, event: { type: 'deal', animMode: 'deal' | 'carry', dealtCount: number, bossCard: object | null, legendCard: object | null } }} Updated state and deal event metadata.
 */
export function dealRoom(state, isCarryover) {
  const carryCard = isCarryover ? state.room.find((card) => card !== null) ?? null : null;
  const nextDeck = [...state.deck];
  const nextRoom = [null, null, null, null];
  let startIdx = 0;

  if (carryCard) {
    nextRoom[0] = carryCard;
    startIdx = 1;
  }

  let dealtCount = 0;
  for (let i = startIdx; i < ROOM_SIZE; i++) {
    if (nextDeck.length === 0) {
      break;
    }
    nextRoom[i] = nextDeck.pop();
    dealtCount++;
  }

  const bossCard = nextRoom.find((card) => card && card.type === 'monster' && card.value === 14) ?? null;
  const legendCard = nextRoom.find((card) => card && card.type === 'weapon' && card.value === 10) ?? null;

  return {
    state: {
      ...state,
      deck: nextDeck,
      room: nextRoom,
      actionsInRoom: 0,
      healedThisRoom: false,
      transitioning: false,
    },
    event: {
      type: 'deal',
      animMode: isCarryover ? 'carry' : 'deal',
      dealtCount,
      bossCard,
      legendCard,
    },
  };
}

/**
 * Determines whether the currently equipped weapon may strike the given monster.
 * After slaying one monster, a weapon can only hit monsters strictly weaker than the last slain.
 * @param {object} state Current game state.
 * @param {{ value: number }} monster Monster card being attacked.
 * @returns {boolean} True when the equipped weapon is eligible for this combat.
 */
export function canUseWeaponOn(state, monster) {
  if (!state.weapon) {
    return false;
  }
  if (state.weapon.slain.length === 0) {
    return true;
  }
  const lastSlain = state.weapon.slain[state.weapon.slain.length - 1];
  return monster.value < lastSlain.value;
}

/**
 * Returns the maximum monster value the equipped weapon can currently defeat.
 * @param {object} state Current game state.
 * @returns {number | null} Maximum monster value, Infinity if unused, or null if unarmed.
 */
export function getWeaponMaxTarget(state) {
  if (!state.weapon) {
    return null;
  }
  if (state.weapon.slain.length === 0) {
    return Infinity;
  }
  return state.weapon.slain[state.weapon.slain.length - 1].value - 1;
}

/**
 * Checks whether fleeing the current room is legally permitted.
 * @param {object} state Current game state.
 * @returns {boolean} True when the player can flee the room right now.
 */
export function canFlee(state) {
  return (
    !state.gameOver &&
    !state.transitioning &&
    state.actionsInRoom === 0 &&
    !state.fledLastRoom &&
    state.deck.length > 0
  );
}

/**
 * Computes the final Scoundrel score for victory or defeat.
 * @param {object} state Final game state.
 * @param {boolean} victory Whether the player cleared the dungeon.
 * @returns {{ score: number, remainingMonsters: number, bonusApplied: number }} Score breakdown.
 */
export function calculateFinalScore(state, victory) {
  if (victory) {
    const bonusApplied =
      state.hp === MAX_HP && state.lastResolvedCard?.type === 'potion'
        ? state.lastResolvedCard.value
        : 0;
    return {
      score: state.hp + bonusApplied,
      remainingMonsters: 0,
      bonusApplied,
    };
  }

  const remainingMonsters = [...state.deck, ...state.room.filter(Boolean)].filter(
    (card) => card.type === 'monster',
  );
  const sumMonsters = remainingMonsters.reduce((acc, card) => acc + card.value, 0);
  return {
    score: -sumMonsters,
    remainingMonsters: remainingMonsters.length,
    bonusApplied: 0,
  };
}

/**
 * Advances room counters and checks for victory or room-clear transitions after a card resolves.
 * @param {object} nextState Partially updated game state after resolving a card.
 * @returns {{ state: object, outcome: 'continue' | 'room-clear' | 'victory' }} Final state and progression signal.
 */
function advanceAfterAction(nextState) {
  const actionsInRoom = nextState.actionsInRoom + 1;
  const remainingInRoom = nextState.room.filter((card) => card !== null).length;
  const totalRemaining = nextState.deck.length + remainingInRoom;

  if (totalRemaining === 0) {
    return {
      state: {
        ...nextState,
        actionsInRoom,
        fledLastRoom: false,
        roomsCleared: nextState.roomsCleared + 1,
        gameOver: true,
        victory: true,
        transitioning: false,
      },
      outcome: 'victory',
    };
  }

  if (actionsInRoom >= ACTIONS_PER_ROOM && nextState.deck.length > 0) {
    return {
      state: {
        ...nextState,
        actionsInRoom,
        fledLastRoom: false,
        roomsCleared: nextState.roomsCleared + 1,
        roomNum: nextState.roomNum + 1,
        transitioning: true,
      },
      outcome: 'room-clear',
    };
  }

  return {
    state: {
      ...nextState,
      actionsInRoom,
      fledLastRoom: false,
    },
    outcome: 'continue',
  };
}

/**
 * Resolves a health potion card in the specified room slot.
 * Only the first potion resolved per room restores health.
 * @param {object} state Current game state.
 * @param {number} slotIdx Room slot index (0 to 3).
 * @returns {{ state: object, event: object } | null} Transition result or null if invalid.
 */
export function resolvePotion(state, slotIdx) {
  const card = state.room[slotIdx];
  if (!card || card.type !== 'potion') {
    return null;
  }

  const nextRoom = [...state.room];
  nextRoom[slotIdx] = null;
  const wasted = state.healedThisRoom;
  const nextHp = wasted ? state.hp : Math.min(MAX_HP, state.hp + card.value);
  const gained = nextHp - state.hp;

  const progressed = advanceAfterAction({
    ...state,
    room: nextRoom,
    discard: [...state.discard, card],
    hp: nextHp,
    healedThisRoom: true,
    lastResolvedCard: card,
  });

  return {
    state: progressed.state,
    event: {
      type: 'potion',
      slotIdx,
      card,
      wasted,
      gained,
      outcome: progressed.outcome,
    },
  };
}

/**
 * Resolves a weapon card in the specified room slot, discarding any previously equipped weapon stack.
 * @param {object} state Current game state.
 * @param {number} slotIdx Room slot index (0 to 3).
 * @returns {{ state: object, event: object } | null} Transition result or null if invalid.
 */
export function resolveWeapon(state, slotIdx) {
  const card = state.room[slotIdx];
  if (!card || card.type !== 'weapon') {
    return null;
  }

  const nextRoom = [...state.room];
  nextRoom[slotIdx] = null;
  const discardedWeapons = state.weapon ? [state.weapon.card, ...state.weapon.slain] : [];

  const progressed = advanceAfterAction({
    ...state,
    room: nextRoom,
    discard: [...state.discard, ...discardedWeapons],
    weapon: { card, slain: [] },
    lastResolvedCard: card,
  });

  return {
    state: progressed.state,
    event: {
      type: 'weapon',
      slotIdx,
      card,
      outcome: progressed.outcome,
    },
  };
}

/**
 * Resolves combat against a monster card either using the equipped weapon or bare-handed.
 * @param {object} state Current game state.
 * @param {number} slotIdx Room slot index (0 to 3).
 * @param {boolean} useWeapon Whether the player chose to strike with the equipped weapon.
 * @returns {{ state: object, event: object } | null} Transition result or null if invalid.
 */
export function resolveMonster(state, slotIdx, useWeapon) {
  const card = state.room[slotIdx];
  if (!card || card.type !== 'monster') {
    return null;
  }

  const nextRoom = [...state.room];
  nextRoom[slotIdx] = null;
  const weaponUsed = useWeapon && canUseWeaponOn(state, card);
  const damage = weaponUsed ? Math.max(0, card.value - state.weapon.card.value) : card.value;
  const nextHp = Math.max(0, state.hp - damage);
  const nextWeapon = weaponUsed
    ? { card: state.weapon.card, slain: [...state.weapon.slain, card] }
    : state.weapon;
  const nextDiscard = weaponUsed ? state.discard : [...state.discard, card];

  const baseState = {
    ...state,
    room: nextRoom,
    discard: nextDiscard,
    weapon: nextWeapon,
    hp: nextHp,
    monstersSlain: state.monstersSlain + 1,
    lastResolvedCard: card,
  };

  if (nextHp <= 0) {
    return {
      state: {
        ...baseState,
        gameOver: true,
        victory: false,
        transitioning: false,
      },
      event: {
        type: 'monster',
        slotIdx,
        card,
        weaponUsed,
        damage,
        outcome: 'defeat',
      },
    };
  }

  const progressed = advanceAfterAction(baseState);
  return {
    state: progressed.state,
    event: {
      type: 'monster',
      slotIdx,
      card,
      weaponUsed,
      damage,
      outcome: progressed.outcome,
    },
  };
}

/**
 * Flees the current room by moving all room cards to the bottom of the deck and dealing a new room.
 * @param {object} state Current game state.
 * @returns {{ state: object, event: object } | null} Transition result or null if fleeing is forbidden.
 */
export function fleeRoom(state) {
  if (!canFlee(state)) {
    return null;
  }

  const cardsToReturn = state.room.filter((card) => card !== null);
  const nextDeck = [...cardsToReturn.reverse(), ...state.deck];
  const intermediateState = {
    ...state,
    deck: nextDeck,
    room: [null, null, null, null],
    fledLastRoom: true,
    roomNum: state.roomNum + 1,
  };

  const dealt = dealRoom(intermediateState, false);
  return {
    state: dealt.state,
    event: {
      type: 'flee',
      dealEvent: dealt.event,
    },
  };
}
