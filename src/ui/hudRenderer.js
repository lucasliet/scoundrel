import { ACTIONS_PER_ROOM, MAX_HP } from '../constants.js';
import { canFlee, getWeaponMaxTarget } from '../engine/gameEngine.js';

/**
 * Creates the 20 health-bar segments inside the HP track once at startup.
 * @param {HTMLElement} hpBarElement Container element for the segmented health bar.
 * @returns {void}
 */
export function initializeHpBar(hpBarElement) {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < MAX_HP; i++) {
    const segment = document.createElement('div');
    segment.className = 'hp-seg';
    fragment.appendChild(segment);
  }
  hpBarElement.appendChild(fragment);
}

/**
 * Updates all HUD readouts to match the current game state.
 * @param {object} state Current game state.
 * @param {object} elements Cached HUD DOM element references.
 * @returns {void}
 */
export function renderHud(state, elements) {
  elements.hpText.textContent = `${state.hp}/${MAX_HP}`;
  const hpTier = state.hp > 12 ? 'high' : state.hp >= 6 ? 'mid' : 'low';
  Array.from(elements.hpBar.children).forEach((segment, idx) => {
    segment.className = idx < state.hp ? `hp-seg filled ${hpTier}` : 'hp-seg';
  });
  elements.lowHpAlert.classList.toggle('active', state.hp > 0 && state.hp <= 5);

  if (state.weapon) {
    const weaponValue = state.weapon.card.value;
    elements.weaponName.textContent = weaponValue === 10 ? 'ESPADA LONGA 10' : `ESPADA ${weaponValue}`;
    const maxTarget = getWeaponMaxTarget(state);
    if (maxTarget === Infinity) {
      elements.weaponCap.textContent = 'QUALQUER INIMIGO';
      elements.weaponCap.className = 'weapon-cap-txt';
    } else {
      elements.weaponCap.textContent = `MÁX: ${maxTarget}`;
      elements.weaponCap.className = 'weapon-cap-txt capped';
    }
  } else {
    elements.weaponName.textContent = 'SEM ARMA';
    elements.weaponCap.textContent = 'MÃOS LIMPAS';
    elements.weaponCap.className = 'weapon-cap-txt';
  }

  elements.deckCount.textContent = String(state.deck.length);
  elements.deckPileCount.textContent = String(state.deck.length);
  elements.discardPileCount.textContent = String(state.discard.length);

  const fleeAllowed = canFlee(state);
  elements.btnFlee.disabled = !fleeAllowed;
  elements.fleeLabel.textContent = fleeAllowed ? 'FUGIR' : 'BLOQUEADO';

  elements.roomNum.textContent = `#${state.roomNum}`;
  const pips = elements.roomPips.querySelectorAll('.pip');
  pips.forEach((pip, idx) => pip.classList.toggle('done', idx < state.actionsInRoom));
  elements.roomPips.classList.toggle('hidden', state.transitioning);
  elements.roomClearBadge.classList.toggle('visible', state.transitioning);

  elements.healStatus.textContent = state.healedThisRoom ? 'USADA' : '1/1';
  elements.healStatus.className = state.healedThisRoom
    ? 'hud-mini-val hud-heal-used'
    : 'hud-mini-val hud-heal-ready';

  const remainingInRoom = state.room.filter(Boolean).length;
  const needed = state.deck.length === 0 ? remainingInRoom : Math.max(0, ACTIONS_PER_ROOM - state.actionsInRoom);
  elements.roomInstruction.textContent =
    state.deck.length === 0
      ? `SALA FINAL — LIMPE AS ${needed} CARTAS RESTANTES`
      : `SALA #${state.roomNum} — RESOLVA MAIS ${needed} ${needed === 1 ? 'CARTA' : 'CARTAS'}`;
}
