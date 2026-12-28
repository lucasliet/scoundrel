import { MAX_HP, SUIT_SYMBOL, formatCardDisplayName, getRankLabel } from './constants.js';
import {
  calculateFinalScore,
  canUseWeaponOn,
  createInitialState,
  dealRoom,
  fleeRoom,
  getWeaponMaxTarget,
  resolveMonster,
  resolvePotion,
  resolveWeapon,
} from './engine/gameEngine.js';
import { createSoundFx } from './audio/soundFx.js';
import { createBackgroundMusic } from './audio/backgroundMusic.js';
import { createParticleFx } from './fx/particleFx.js';
import { createCardBackElement, createCardFaceElement } from './ui/cardRenderer.js';
import { initializeHpBar, renderHud } from './ui/hudRenderer.js';
import { createModalController } from './ui/modalController.js';
import {
  getSlotCenter,
  loadBestScore,
  saveBestScore,
  setEventTicker,
  spawnFloatingPopup,
  triggerDamageFeedback,
  triggerHealFeedback,
} from './ui/feedbackEffects.js';
import { createSeededRng, parseSeedFromSearch } from './engine/prng.js';
import { registerScoundrelWebMcp, serializeGameState } from './webmcp/scoundrelTools.js';

const elements = {
  app: document.getElementById('app'),
  vignette: document.getElementById('damage-vignette'),
  fxCanvas: document.getElementById('fx-canvas'),
  bestScore: document.getElementById('best-score'),
  btnMute: document.getElementById('btn-mute'),
  btnRules: document.getElementById('btn-rules'),
  btnRestart: document.getElementById('btn-restart'),
  btnPlayAgain: document.getElementById('btn-play-again'),
  btnFlee: document.getElementById('btn-flee'),
  fleeLabel: document.getElementById('flee-label'),
  hpText: document.getElementById('hp-text'),
  hpBar: document.getElementById('hp-bar'),
  lowHpAlert: document.getElementById('low-hp-alert'),
  weaponName: document.getElementById('hud-weapon-name'),
  weaponCap: document.getElementById('hud-weapon-cap'),
  deckCount: document.getElementById('hud-deck-count'),
  roomNum: document.getElementById('hud-room-num'),
  roomPips: document.getElementById('room-pips'),
  roomClearBadge: document.getElementById('room-clear-badge'),
  healStatus: document.getElementById('hud-heal-status'),
  ticker: document.getElementById('event-ticker'),
  roomInstruction: document.getElementById('room-instruction'),
  roomGrid: document.getElementById('room-grid'),
  deckPile: document.getElementById('deck-pile'),
  deckPileCount: document.getElementById('deck-pile-count'),
  discardPile: document.getElementById('discard-pile'),
  discardPileCount: document.getElementById('discard-pile-count'),
  weaponStack: document.getElementById('weapon-stack-area'),
  rulesDialog: document.getElementById('rules-modal'),
  endDialog: document.getElementById('end-modal'),
  endTitle: document.getElementById('end-title'),
  endSubtitle: document.getElementById('end-subtitle'),
  endScore: document.getElementById('end-score'),
  endRooms: document.getElementById('end-rooms'),
  endSlain: document.getElementById('end-slain'),
  endHp: document.getElementById('end-hp'),
};

const soundFx = createSoundFx();
const backgroundMusic = createBackgroundMusic();
const particleFx = createParticleFx(elements.fxCanvas);
const modalController = createModalController(elements);

let state = createInitialState();
let activePopoverSlot = null;
let roomTransitionTimer = null;
let endModalTimer = null;

/**
 * Cancels any pending transition or end-game timers before starting a fresh run.
 * @returns {void}
 */
function clearScheduledTimers() {
  if (roomTransitionTimer !== null) {
    window.clearTimeout(roomTransitionTimer);
    roomTransitionTimer = null;
  }
  if (endModalTimer !== null) {
    window.clearTimeout(endModalTimer);
    endModalTimer = null;
  }
}

/**
 * Starts a brand-new Scoundrel dungeon run, optionally seeded for deterministic playback.
 * @param {number | null} [seed=null] Optional integer PRNG seed.
 * @returns {void}
 */
function startNewRun(seed = null) {
  clearScheduledTimers();
  activePopoverSlot = null;
  modalController.closeEndSummary();
  const rng = Number.isSafeInteger(seed) ? createSeededRng(seed) : Math.random;
  backgroundMusic.setPaused(false);
  state = createInitialState(rng);
  applyDealRoom(false);
  setEventTicker(elements.ticker, 'BEM-VINDO À MASMORRA! ESCOLHA 3 DAS 4 CARTAS PARA AVANÇAR.');
}

/**
 * Deals a room through the pure engine, plays staggered deal audio, and renders the board.
 * @param {boolean} isCarryover Whether to keep the surviving card in slot 0.
 * @returns {void}
 */
function applyDealRoom(isCarryover) {
  activePopoverSlot = null;
  const result = dealRoom(state, isCarryover);
  state = result.state;

  for (let i = 0; i < result.event.dealtCount; i++) {
    soundFx.deal(i);
  }

  renderGame(result.event.animMode);

  if (result.event.bossCard) {
    setEventTicker(
      elements.ticker,
      `⚠️ ${formatCardDisplayName(result.event.bossCard)} • 14 ATQ SURGIU NA SALA!`,
      'boss',
    );
  } else if (result.event.legendCard) {
    setEventTicker(elements.ticker, '✨ A ESPADA MAIS LONGA! • 10 ATQ ESTÁ NA MESA!');
  }
}

/**
 * Builds the warning badge shown above unusable potions or dull-weapon targets.
 * @param {{ type: string, value: number }} card Card descriptor.
 * @returns {HTMLDivElement | null} Warning element or null when no warning applies.
 */
function createWarningBadge(card) {
  if (card.type === 'potion' && state.healedThisRoom) {
    const warn = document.createElement('div');
    warn.className = 'card-warn-top';
    warn.textContent = 'SEM EFEITO';
    return warn;
  }
  if (card.type === 'monster' && state.weapon && !canUseWeaponOn(state, card)) {
    const warn = document.createElement('div');
    warn.className = 'card-warn-top';
    warn.textContent = `LÂMINA CEGA (MÁX ${getWeaponMaxTarget(state)})`;
    return warn;
  }
  return null;
}

/**
 * Builds the bottom stat badge summarizing a card's combat or healing value.
 * @param {{ type: string, value: number }} card Card descriptor.
 * @returns {HTMLDivElement} Badge element.
 */
function createStatTag(card) {
  const tag = document.createElement('div');
  if (card.type === 'monster') {
    const isBoss = card.value === 14;
    tag.className = isBoss ? 'card-tag tag-boss' : 'card-tag tag-monster';
    tag.textContent = isBoss ? 'CHEFE • 14 ATQ' : `${card.value} ATQ`;
    return tag;
  }
  if (card.type === 'potion') {
    tag.className = state.healedThisRoom ? 'card-tag tag-wasted' : 'card-tag tag-potion';
    tag.textContent = state.healedThisRoom ? '0 VIDA' : `+${card.value} VIDA`;
    return tag;
  }
  tag.className = 'card-tag tag-weapon';
  tag.textContent = `${card.value} ATQ`;
  return tag;
}

/**
 * Builds the inline combat choice overlay allowing weapon or bare-handed attack.
 * @param {number} slotIdx Room slot index of the target monster.
 * @param {{ suit: 'spades' | 'clubs' | 'hearts' | 'diamonds', value: number }} card Monster card.
 * @returns {HTMLDivElement} Popover element.
 */
function createCombatPopover(slotIdx, card) {
  const weaponValue = state.weapon.card.value;
  const weaponDamage = Math.max(0, card.value - weaponValue);

  const popover = document.createElement('div');
  popover.className = 'combat-popover';

  const title = document.createElement('div');
  title.className = 'popover-title';
  title.textContent = `ATACAR ${getRankLabel(card.value)}${SUIT_SYMBOL[card.suit]}?`;

  const weaponBtn = document.createElement('button');
  weaponBtn.type = 'button';
  weaponBtn.className = 'combat-btn use-weapon';
  weaponBtn.dataset.action = 'weapon';
  const weaponLabel = document.createElement('span');
  weaponLabel.textContent = '⚔️ USAR ARMA';
  const weaponCost = document.createElement('small');
  weaponCost.textContent = weaponDamage === 0 ? '0 DANO!' : `-${weaponDamage} VIDA`;
  weaponBtn.append(weaponLabel, weaponCost);
  weaponBtn.addEventListener('click', () => handleMonsterResolution(slotIdx, true));

  const bareBtn = document.createElement('button');
  bareBtn.type = 'button';
  bareBtn.className = 'combat-btn bare-hands';
  bareBtn.dataset.action = 'bare';
  const bareLabel = document.createElement('span');
  bareLabel.textContent = '👊 MÃOS LIMPAS';
  const bareCost = document.createElement('small');
  bareCost.textContent = `-${card.value} VIDA`;
  bareBtn.append(bareLabel, bareCost);
  bareBtn.addEventListener('click', () => handleMonsterResolution(slotIdx, false));

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'combat-cancel';
  cancelBtn.dataset.action = 'cancel';
  cancelBtn.textContent = 'Cancelar';
  cancelBtn.addEventListener('click', () => {
    activePopoverSlot = null;
    renderGame();
  });

  popover.append(title, weaponBtn, bareBtn, cancelBtn);
  return popover;
}

/**
 * Renders the four active room slots, card art, warning badges, and inline combat overlay.
 * @param {'' | 'deal' | 'carry'} animMode Animation style applied to newly dealt cards.
 * @returns {void}
 */
function renderRoom(animMode) {
  Array.from(elements.roomGrid.children).forEach((slotEl, idx) => {
    slotEl.innerHTML = '';
    const card = state.room[idx];
    if (!card) {
      return;
    }

    const cardEl = document.createElement('div');
    const isBoss = card.type === 'monster' && card.value === 14;
    const isLegend = card.type === 'weapon' && card.value === 10;
    const animClass =
      animMode === 'deal' ? 'dealing' : animMode === 'carry' ? (idx === 0 ? 'carryover' : 'dealing') : '';

    cardEl.className = [
      'card',
      animClass,
      isBoss ? 'boss-card' : '',
      isLegend ? 'legendary-card' : '',
    ]
      .filter(Boolean)
      .join(' ');

    if (animMode === 'deal' || (animMode === 'carry' && idx > 0)) {
      cardEl.style.animationDelay = `${idx * 0.06}s`;
    }

    const warning = createWarningBadge(card);
    if (warning) {
      cardEl.appendChild(warning);
    }

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'card-trigger';
    trigger.dataset.cardType = card.type;
    trigger.dataset.cardSuit = card.suit;
    trigger.dataset.cardValue = String(card.value);
    const isWastedPotion = card.type === 'potion' && state.healedThisRoom;
    const isWeaponBlocked = card.type === 'monster' && state.weapon && !canUseWeaponOn(state, card);
    if (isWastedPotion) {
      trigger.dataset.wasted = 'true';
      trigger.dataset.state = 'wasted';
    } else if (isWeaponBlocked) {
      trigger.dataset.weaponBlocked = 'true';
      trigger.dataset.state = 'weapon-blocked';
    } else {
      trigger.dataset.state = 'ready';
    }
    trigger.setAttribute('aria-label', formatCardDisplayName(card));
    trigger.appendChild(createCardFaceElement(card, { highPriority: state.roomNum === 1 && idx < 2 }));
    trigger.addEventListener('click', () => handleCardClick(idx));
    cardEl.appendChild(trigger);

    cardEl.appendChild(createStatTag(card));

    if (activePopoverSlot === idx && card.type === 'monster' && canUseWeaponOn(state, card)) {
      cardEl.appendChild(createCombatPopover(idx, card));
    }

    slotEl.appendChild(cardEl);
  });
}

/**
 * Renders the deck pile, discard pile, and equipped weapon stack in the lower playmat tray.
 * @returns {void}
 */
function renderPilesAndWeapon() {
  elements.deckPile.querySelectorAll('.deck-stack-card').forEach((node) => node.remove());
  const deckLayers = Math.min(3, Math.ceil(state.deck.length / 14));
  for (let i = 0; i < deckLayers; i++) {
    const layer = document.createElement('div');
    layer.className = 'deck-stack-card';
    layer.style.transform = `translate(${-i * 2}px, ${-i * 2}px)`;
    layer.appendChild(createCardBackElement());
    elements.deckPile.appendChild(layer);
  }

  elements.discardPile.querySelectorAll('.deck-stack-card').forEach((node) => node.remove());
  if (state.discard.length > 0) {
    const topDiscard = state.discard[state.discard.length - 1];
    const discardEl = document.createElement('div');
    discardEl.className = 'deck-stack-card discard-top-card';
    discardEl.appendChild(createCardFaceElement(topDiscard, { compact: true }));
    elements.discardPile.appendChild(discardEl);
  }

  elements.weaponStack.innerHTML = '';
  if (!state.weapon) {
    const emptySlot = document.createElement('div');
    emptySlot.className = 'weapon-empty-slot';
    const icon = document.createElement('span');
    icon.className = 'weapon-empty-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '⚔️';
    const label = document.createElement('span');
    label.textContent = 'SEM ARMA';
    emptySlot.append(icon, label);
    elements.weaponStack.appendChild(emptySlot);
    return;
  }

  const weaponEl = document.createElement('div');
  weaponEl.className = 'stacked-card';
  weaponEl.style.left = '12px';
  weaponEl.style.top = '4px';
  weaponEl.style.zIndex = '1';
  weaponEl.appendChild(createCardFaceElement(state.weapon.card, { compact: true }));
  elements.weaponStack.appendChild(weaponEl);

  const visibleSlain = state.weapon.slain.slice(-4);
  visibleSlain.forEach((monsterCard, idx) => {
    const slainEl = document.createElement('div');
    slainEl.className = 'stacked-card';
    slainEl.style.left = `${34 + idx * 18}px`;
    slainEl.style.top = `${10 + idx * 4}px`;
    slainEl.style.zIndex = String(idx + 2);
    slainEl.appendChild(createCardFaceElement(monsterCard, { compact: true }));
    elements.weaponStack.appendChild(slainEl);
  });
}

/**
 * Synchronizes the background music phase and dynamic tension with remaining cards.
 * @returns {void}
 */
function syncMusicState() {
  const remainingCards = state.deck.length + state.room.filter(Boolean).length;
  backgroundMusic.setProgress(remainingCards);
  const status = backgroundMusic.getStatus();
  elements.app.dataset.musicPhase = status.phase;
  elements.app.dataset.musicTension = String(status.tension);
}

/**
 * Re-renders the entire interface from the current game state.
 * @param {'' | 'deal' | 'carry'} [animMode=''] Optional card entrance animation mode.
 * @returns {void}
 */
function renderGame(animMode = '') {
  renderHud(state, elements);
  renderRoom(animMode);
  renderPilesAndWeapon();
  syncMusicState();
}

/**
 * Processes progression outcomes emitted by engine action transitions.
 * @param {'continue' | 'room-clear' | 'victory' | 'defeat'} outcome Outcome reported by the engine.
 * @returns {void}
 */
function handleOutcome(outcome) {
  if (outcome === 'victory') {
    renderGame();
    finishGame(true);
    return;
  }
  if (outcome === 'defeat') {
    renderGame();
    finishGame(false);
    return;
  }
  if (outcome === 'room-clear') {
    renderGame();
    roomTransitionTimer = window.setTimeout(() => {
      roomTransitionTimer = null;
      applyDealRoom(true);
    }, 420);
    return;
  }
  renderGame();
}

/**
 * Handles user interaction on a room card slot.
 * @param {number} slotIdx Room slot index (0 to 3).
 * @returns {void}
 */
function handleCardClick(slotIdx) {
  if (state.gameOver || state.transitioning) {
    return;
  }
  const card = state.room[slotIdx];
  if (!card) {
    return;
  }

  if (activePopoverSlot !== null && activePopoverSlot !== slotIdx) {
    activePopoverSlot = null;
  }

  if (card.type === 'potion') {
    handlePotionResolution(slotIdx);
    return;
  }
  if (card.type === 'weapon') {
    handleWeaponResolution(slotIdx);
    return;
  }
  if (canUseWeaponOn(state, card)) {
    activePopoverSlot = activePopoverSlot === slotIdx ? null : slotIdx;
    renderGame();
    return;
  }
  handleMonsterResolution(slotIdx, false);
}

/**
 * Resolves a potion card through the engine and plays matching audiovisual feedback.
 * @param {number} slotIdx Room slot index.
 * @returns {void}
 */
function handlePotionResolution(slotIdx) {
  const result = resolvePotion(state, slotIdx);
  if (!result) {
    return;
  }
  state = result.state;
  const { card, wasted, gained, outcome } = result.event;
  const slotElement = elements.roomGrid.children[slotIdx];

  if (wasted) {
    soundFx.fizzle();
    spawnFloatingPopup(slotElement, 'DESPERDIÇADA!', '#fda4af');
    setEventTicker(elements.ticker, 'POÇÃO DESPERDIÇADA! APENAS 1 CURA POR SALA.', 'danger');
  } else {
    soundFx.heal();
    triggerHealFeedback({ vignette: elements.vignette, slotElement, particleFx });
    spawnFloatingPopup(slotElement, gained > 0 ? `+${gained} VIDA!` : 'VIDA CHEIA!', '#6ee7b7');
    setEventTicker(
      elements.ticker,
      `🧪 POÇÃO DE ${card.value} • RECUPEROU +${gained} VIDA (${state.hp}/${MAX_HP})`,
      'heal',
    );
  }

  handleOutcome(outcome);
}

/**
 * Resolves a weapon card through the engine and plays equip feedback.
 * @param {number} slotIdx Room slot index.
 * @returns {void}
 */
function handleWeaponResolution(slotIdx) {
  const result = resolveWeapon(state, slotIdx);
  if (!result) {
    return;
  }
  state = result.state;
  const { card, outcome } = result.event;
  const slotElement = elements.roomGrid.children[slotIdx];
  const center = getSlotCenter(slotElement);

  soundFx.equip();
  particleFx.burst(center.x, center.y, '#f4cf65', 22, 5.5);
  spawnFloatingPopup(slotElement, `EQUIPADA! ${card.value} ATQ`, '#fde047');

  const tickerMsg =
    card.value === 10
      ? '⚔️ A ESPADA MAIS LONGA! • 10 ATQ EQUIPADA!'
      : `⚔️ ESPADA ${card.value} ATQ EQUIPADA! PRONTA PARA COMBATE.`;
  setEventTicker(elements.ticker, tickerMsg);

  handleOutcome(outcome);
}

/**
 * Resolves monster combat through the engine and triggers slash, punch, or damage FX.
 * @param {number} slotIdx Room slot index.
 * @param {boolean} useWeapon Whether the player attacked with the equipped weapon.
 * @returns {void}
 */
function handleMonsterResolution(slotIdx, useWeapon) {
  activePopoverSlot = null;
  const previousWeaponValue = state.weapon?.card.value ?? 0;
  const result = resolveMonster(state, slotIdx, useWeapon);
  if (!result) {
    return;
  }
  state = result.state;
  const { card, weaponUsed, damage, outcome } = result.event;
  const slotElement = elements.roomGrid.children[slotIdx];
  const center = getSlotCenter(slotElement);

  if (weaponUsed) {
    soundFx.slash(card.value === 14);
    particleFx.slash(center.x, center.y, card.value === 14 ? '#ef4444' : '#fde047');
    particleFx.burst(center.x, center.y, '#f4cf65', 16, 5);
    if (damage === 0) {
      spawnFloatingPopup(slotElement, '0 DANO! ABATIDO!', '#6ee7b7');
      setEventTicker(elements.ticker, `⚔️ ${formatCardDisplayName(card)} ABATIDO • 0 DANO!`, 'heal');
    } else {
      triggerDamageFeedback(damage, { vignette: elements.vignette, app: elements.app, slotElement, particleFx });
      spawnFloatingPopup(slotElement, `-${damage} VIDA`, '#ff6b78');
      setEventTicker(
        elements.ticker,
        `⚔️ ${card.value} VS ESPADA ${previousWeaponValue} • -${damage} VIDA`,
        'danger',
      );
    }
  } else {
    soundFx.punch();
    triggerDamageFeedback(damage, { vignette: elements.vignette, app: elements.app, slotElement, particleFx });
    spawnFloatingPopup(slotElement, `-${damage} VIDA`, '#ff4d5a');
    setEventTicker(
      elements.ticker,
      `👊 MÃOS LIMPAS VS ${formatCardDisplayName(card)} • -${damage} VIDA`,
      'danger',
    );
  }

  handleOutcome(outcome);
}

/**
 * Attempts to flee the current room and deal four fresh cards.
 * @returns {void}
 */
function handleFlee() {
  const result = fleeRoom(state);
  if (!result) {
    return;
  }
  activePopoverSlot = null;
  state = result.state;
  soundFx.flee();
  for (let i = 0; i < result.event.dealEvent.dealtCount; i++) {
    soundFx.deal(i);
  }
  setEventTicker(elements.ticker, '🏃 VOCÊ FUGIU DA SALA! FUGA BLOQUEADA NA PRÓXIMA SALA.');
  renderGame(result.event.dealEvent.animMode);
}

/**
 * Finalizes the run, plays victory or defeat FX, persists best score, and opens the summary dialog.
 * @param {boolean} victory Whether the dungeon was cleared.
 * @returns {void}
 */
function finishGame(victory) {
  const scoreSummary = calculateFinalScore(state, victory);
  saveBestScore(scoreSummary.score, elements.bestScore);

  let title = '💀 VOCÊ FOI DERROTADO';
  let subtitle = `Você caiu na Sala #${state.roomNum}. Restaram ${scoreSummary.remainingMonsters} monstros na masmorra.`;

  if (victory) {
    backgroundMusic.setPaused(true);
    soundFx.victory();
    particleFx.confetti();
    title = '🏆 VITÓRIA NA MASMORRA!';
    subtitle =
      scoreSummary.bonusApplied > 0
        ? `Masmorra conquistada com Vida Máxima! Bônus de Poção Final (+${scoreSummary.bonusApplied})!`
        : 'Você sobreviveu a todas as 44 cartas da masmorra!';
  } else {
    backgroundMusic.setPaused(true);
    soundFx.defeat();
  }

  endModalTimer = window.setTimeout(() => {
    endModalTimer = null;
    modalController.showEndSummary({
      title,
      subtitle,
      score: scoreSummary.score,
      roomsCleared: state.roomsCleared,
      monstersSlain: state.monstersSlain,
      hpText: `${state.hp}/${MAX_HP}`,
    });
  }, 450);
}

/**
 * Toggles audio mute state and syncs the mute button label and ARIA attribute.
 * @returns {boolean} True when audio is now muted.
 */
function toggleMute() {
  const isMuted = soundFx.toggleMute();
  backgroundMusic.setMuted(isMuted);
  elements.btnMute.textContent = isMuted ? '🔇 MUDO' : '🔊 SOM';
  elements.btnMute.setAttribute('aria-pressed', String(isMuted));
  return isMuted;
}

/**
 * Resolves a room card directly for programmatic callers such as WebMCP tools.
 * @param {number} slotIdx Zero-based room slot index.
 * @param {boolean} useWeapon Whether to attack with the equipped weapon for monster cards.
 * @returns {boolean} True when the action resolved a card.
 */
function playCardDirect(slotIdx, useWeapon) {
  if (state.gameOver || state.transitioning) {
    return false;
  }
  const card = state.room[slotIdx];
  if (!card) {
    return false;
  }
  if (card.type === 'potion') {
    handlePotionResolution(slotIdx);
    return true;
  }
  if (card.type === 'weapon') {
    handleWeaponResolution(slotIdx);
    return true;
  }
  handleMonsterResolution(slotIdx, useWeapon);
  return true;
}

const UNLOCK_EVENTS = ['pointerdown', 'click', 'touchstart', 'keydown'];

/**
 * Unlocks Web Audio background music and detaches gesture listeners only once audio is running.
 * @returns {void}
 */
function attemptMusicUnlock() {
  if (backgroundMusic.unlock()) {
    for (const eventName of UNLOCK_EVENTS) {
      document.removeEventListener(eventName, attemptMusicUnlock);
    }
  }
}

/**
 * Wires all persistent DOM event listeners and keyboard shortcuts.
 * @returns {void}
 */
function bindEvents() {
  elements.btnFlee.addEventListener('click', handleFlee);
  elements.btnRestart.addEventListener('click', () => startNewRun());
  elements.btnPlayAgain.addEventListener('click', () => startNewRun());
  elements.btnMute.addEventListener('click', toggleMute);
  elements.btnRules.addEventListener('click', () => modalController.openRules());

  for (const eventName of UNLOCK_EVENTS) {
    document.addEventListener(eventName, attemptMusicUnlock, { passive: true });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && activePopoverSlot !== null && !elements.rulesDialog.open && !elements.endDialog.open) {
      activePopoverSlot = null;
      renderGame();
    }
  });
}

const gameApi = {
  getState: () => state,
  getSnapshot: () =>
    serializeGameState(
      state,
      activePopoverSlot,
      soundFx.isMuted(),
      elements.bestScore.textContent,
      backgroundMusic.getStatus(),
    ),
  playCard: playCardDirect,
  flee: () => {
    const previousRoom = state.roomNum;
    handleFlee();
    return state.roomNum !== previousRoom;
  },
  startNewRun,
  toggleMute,
  openRules: () => modalController.openRules(),
};

initializeHpBar(elements.hpBar);
loadBestScore(elements.bestScore);
bindEvents();
startNewRun(parseSeedFromSearch(window.location.search));
attemptMusicUnlock();
registerScoundrelWebMcp(gameApi);
