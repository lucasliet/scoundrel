import { SUITS } from '../constants.js';

/**
 * Shuffles a card array in place using Fisher-Yates with an injectable RNG.
 * @template T
 * @param {T[]} items Array to shuffle.
 * @param {() => number} rng Random number generator returning values in [0, 1).
 * @returns {T[]} Shuffled copy of the input array.
 */
function shuffleCards(items, rng) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Builds and shuffles a standard 44-card Scoundrel dungeon deck.
 * Red face cards and red aces (J, Q, K, A of hearts/diamonds) are excluded.
 * @param {() => number} [rng=Math.random] Injectable random source for deterministic tests.
 * @returns {Array<{ id: number, suit: 'spades' | 'clubs' | 'hearts' | 'diamonds', value: number, type: 'monster' | 'potion' | 'weapon' }>} Shuffled 44-card deck.
 */
export function createDeck(rng = Math.random) {
  const deck = [];
  let nextId = 1;

  for (const suit of SUITS) {
    const isBlack = suit === 'spades' || suit === 'clubs';
    const maxVal = isBlack ? 14 : 10;
    const type = isBlack ? 'monster' : suit === 'hearts' ? 'potion' : 'weapon';

    for (let value = 2; value <= maxVal; value++) {
      deck.push({ id: nextId++, suit, value, type });
    }
  }

  return shuffleCards(deck, rng);
}
