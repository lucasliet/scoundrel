import { CARD_ASSETS, SUIT_SYMBOL, getCardAssetPath, getRankLabel } from '../constants.js';

/**
 * Creates a DOM element for a single playing card face using generated WebP artwork.
 * @param {{ suit: 'spades' | 'clubs' | 'hearts' | 'diamonds', value: number, type: 'monster' | 'potion' | 'weapon' }} card Card descriptor.
 * @param {{ compact?: boolean, highPriority?: boolean }} [options={}] Rendering options for stacked/discard views and fetch priority.
 * @returns {HTMLDivElement} Rendered card face element.
 */
export function createCardFaceElement(card, options = {}) {
  const { compact = false, highPriority = false } = options;
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const isBoss = card.type === 'monster' && card.value === 14;
  const isLegend = card.type === 'weapon' && card.value === 10;

  const face = document.createElement('div');
  face.className = [
    'card-face',
    isRed ? 'is-red' : 'is-black',
    isBoss ? 'is-boss' : '',
    isLegend ? 'is-legend' : '',
    compact ? 'compact' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const rankLabel = getRankLabel(card.value);
  const symbol = SUIT_SYMBOL[card.suit];

  const topIndex = createCardIndexElement(rankLabel, symbol, 'card-index-top');
  const bottomIndex = createCardIndexElement(rankLabel, symbol, 'card-index-bottom');

  const art = document.createElement('img');
  art.className = compact ? 'card-art card-art-compact' : 'card-art';
  art.src = getCardAssetPath(card);
  art.alt = '';
  art.width = 360;
  art.height = 360;
  art.decoding = 'async';
  if (highPriority) {
    art.setAttribute('fetchpriority', 'high');
  }

  face.append(topIndex, art, bottomIndex);
  return face;
}

/**
 * Creates a corner rank-and-suit index element for a playing card.
 * @param {string} rankLabel Short rank string such as "7" or "A".
 * @param {string} symbol Unicode suit symbol.
 * @param {string} positionClass CSS modifier class for top or bottom corner placement.
 * @returns {HTMLDivElement} Corner index element.
 */
function createCardIndexElement(rankLabel, symbol, positionClass) {
  const index = document.createElement('div');
  index.className = `card-index ${positionClass}`;
  index.setAttribute('aria-hidden', 'true');

  const rank = document.createElement('span');
  rank.className = 'card-rank';
  rank.textContent = rankLabel;

  const suit = document.createElement('span');
  suit.className = 'card-suit';
  suit.textContent = symbol;

  index.append(rank, suit);
  return index;
}

/**
 * Creates a DOM element for the ornate tarot card back image.
 * @returns {HTMLImageElement} Card back image element.
 */
export function createCardBackElement() {
  const img = document.createElement('img');
  img.className = 'card-back-img';
  img.src = CARD_ASSETS.back;
  img.alt = '';
  img.width = 360;
  img.height = 540;
  img.decoding = 'async';
  return img;
}
