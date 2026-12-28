export const MAX_HP = 20;
export const ROOM_SIZE = 4;
export const ACTIONS_PER_ROOM = 3;
export const STORAGE_KEY = 'scoundrel_best_score_v1';

export const SUITS = Object.freeze(['spades', 'clubs', 'hearts', 'diamonds']);

export const SUIT_SYMBOL = Object.freeze({
  spades: '♠',
  clubs: '♣',
  hearts: '♥',
  diamonds: '♦',
});

export const SUIT_NAME_PT = Object.freeze({
  spades: 'ESPADAS',
  clubs: 'PAUS',
  hearts: 'COPAS',
  diamonds: 'OUROS',
});

export const RANK_LABEL = Object.freeze({
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
});

export const RANK_NAME_PT = Object.freeze({
  11: 'VALETE',
  12: 'DAMA',
  13: 'REI',
  14: 'ÁS',
});

export const CARD_ASSETS = Object.freeze({
  back: './assets/cards/card-back.webp',
  monsterLow: './assets/cards/monster-low.webp',
  monsterMid: './assets/cards/monster-mid.webp',
  monsterCourt: './assets/cards/monster-court.webp',
  monsterBoss: './assets/cards/monster-boss.webp',
  potionElixir: './assets/cards/potion-elixir.webp',
  weaponBlade: './assets/cards/weapon-blade.webp',
  weaponLegend: './assets/cards/weapon-legend.webp',
});

/**
 * Returns the short playing-card rank label for display on card corners.
 * @param {number} value Numeric card value from 2 to 14.
 * @returns {string} Rank string such as "7", "J", "Q", "K", or "A".
 */
export function getRankLabel(value) {
  return RANK_LABEL[value] ?? String(value);
}

/**
 * Resolves the relative WebP artwork path matching a card's type and rank.
 * @param {{ type: 'monster' | 'potion' | 'weapon', value: number }} card Card descriptor.
 * @returns {string} Relative asset URL for the card's front illustration.
 */
export function getCardAssetPath(card) {
  if (card.type === 'potion') {
    return CARD_ASSETS.potionElixir;
  }
  if (card.type === 'weapon') {
    return card.value === 10 ? CARD_ASSETS.weaponLegend : CARD_ASSETS.weaponBlade;
  }
  if (card.value === 14) {
    return CARD_ASSETS.monsterBoss;
  }
  if (card.value >= 11) {
    return CARD_ASSETS.monsterCourt;
  }
  if (card.value >= 6) {
    return CARD_ASSETS.monsterMid;
  }
  return CARD_ASSETS.monsterLow;
}

/**
 * Formats the localized Portuguese card display name for status banners and labels.
 * @param {{ suit: 'spades' | 'clubs' | 'hearts' | 'diamonds', value: number, type: 'monster' | 'potion' | 'weapon' }} card Card descriptor.
 * @returns {string} Human-readable card title in Portuguese.
 */
export function formatCardDisplayName(card) {
  const suitPt = SUIT_NAME_PT[card.suit];
  const rankPt = RANK_NAME_PT[card.value] ?? String(card.value);
  if (card.type === 'weapon' && card.value === 10) {
    return 'A ESPADA MAIS LONGA! (10♦)';
  }
  if (card.type === 'monster' && card.value === 14) {
    return `CHEFE: ÁS DE ${suitPt}`;
  }
  return `${rankPt} DE ${suitPt}`;
}
