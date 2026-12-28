import { STORAGE_KEY } from '../constants.js';

/**
 * Updates the dynamic event ticker message and visual tone.
 * @param {HTMLElement} tickerElement Ticker banner element.
 * @param {string} message Message text to display.
 * @param {'' | 'danger' | 'heal' | 'boss'} [tone=''] Optional semantic style modifier.
 * @returns {void}
 */
export function setEventTicker(tickerElement, message, tone = '') {
  tickerElement.textContent = message;
  tickerElement.className = tone ? `event-ticker ${tone}` : 'event-ticker';
}

/**
 * Computes the screen-space center coordinates of a room slot element.
 * @param {HTMLElement | undefined} slotElement Target slot element.
 * @returns {{ x: number, y: number }} Center position in CSS pixels.
 */
export function getSlotCenter(slotElement) {
  if (!slotElement) {
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }
  const rect = slotElement.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

/**
 * Spawns a temporary floating retro text popup above the given room slot.
 * @param {HTMLElement | undefined} slotElement Slot where the action occurred.
 * @param {string} text Short feedback label.
 * @param {string} [color='#fde047'] Text color.
 * @returns {void}
 */
export function spawnFloatingPopup(slotElement, text, color = '#fde047') {
  const rect = slotElement
    ? slotElement.getBoundingClientRect()
    : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
  const popup = document.createElement('div');
  popup.className = 'float-popup';
  popup.textContent = text;
  popup.style.color = color;
  popup.style.left = `${rect.left + rect.width / 2}px`;
  popup.style.top = `${rect.top + rect.height * 0.35}px`;
  document.body.appendChild(popup);
  window.setTimeout(() => popup.remove(), 1100);
}

/**
 * Triggers damage vignette flash, screen shake, and crimson particle burst.
 * @param {number} damage Damage amount taken by the player.
 * @param {{ vignette: HTMLElement, app: HTMLElement, slotElement: HTMLElement | undefined, particleFx: object }} context Visual effect targets.
 * @returns {void}
 */
export function triggerDamageFeedback(damage, context) {
  if (damage <= 0) {
    return;
  }
  const { vignette, app, slotElement, particleFx } = context;
  vignette.classList.remove('flash');
  void vignette.offsetWidth;
  vignette.classList.add('flash');
  window.setTimeout(() => vignette.classList.remove('flash'), 220);

  app.classList.remove('shake-sm', 'shake-lg');
  void app.offsetWidth;
  app.classList.add(damage >= 6 ? 'shake-lg' : 'shake-sm');
  window.setTimeout(() => app.classList.remove('shake-sm', 'shake-lg'), 400);

  const center = getSlotCenter(slotElement);
  particleFx.burst(center.x, center.y, '#ef4444', 20, 6);
}

/**
 * Triggers emerald healing vignette flash and particle burst.
 * @param {{ vignette: HTMLElement, slotElement: HTMLElement | undefined, particleFx: object }} context Visual effect targets.
 * @returns {void}
 */
export function triggerHealFeedback(context) {
  const { vignette, slotElement, particleFx } = context;
  vignette.classList.add('heal-flash');
  window.setTimeout(() => vignette.classList.remove('heal-flash'), 250);
  const center = getSlotCenter(slotElement);
  particleFx.burst(center.x, center.y, '#34d399', 22, 5);
}

/**
 * Reads the persisted best score from localStorage when available.
 * @param {HTMLElement} bestScoreElement Badge element displaying the record.
 * @returns {void}
 */
export function loadBestScore(bestScoreElement) {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== null) {
      bestScoreElement.textContent = stored;
    }
  } catch {
    bestScoreElement.textContent = '--';
  }
}

/**
 * Saves a new best score to localStorage when it surpasses the previous record.
 * @param {number} score Final score from the finished run.
 * @param {HTMLElement} bestScoreElement Badge element displaying the record.
 * @returns {void}
 */
export function saveBestScore(score, bestScoreElement) {
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    if (current === null || score > Number(current)) {
      localStorage.setItem(STORAGE_KEY, String(score));
      bestScoreElement.textContent = String(score);
    }
  } catch {
    return;
  }
}
