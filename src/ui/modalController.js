/**
 * Checks whether a pointer event landed strictly outside a dialog's content bounding box.
 * @param {PointerEvent} event Pointer event dispatched on the dialog.
 * @param {HTMLDialogElement} dialog Target dialog element.
 * @returns {boolean} True when coordinates fall outside the dialog box.
 */
function isOutsideDialogBounds(event, dialog) {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Installs a light-dismiss fallback for browsers without native dialog closedby support.
 * @param {HTMLDialogElement} dialog Modal dialog configured with closedby="any".
 * @returns {void}
 */
function attachClosedByFallback(dialog) {
  // Safari does not yet implement HTMLDialogElement.prototype.closedBy
  if ('closedBy' in HTMLDialogElement.prototype) {
    return;
  }
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (event) => {
    pressedOutside = isOutsideDialogBounds(event, dialog);
  });
  dialog.addEventListener('pointerup', (event) => {
    if (pressedOutside && isOutsideDialogBounds(event, dialog)) {
      dialog.close();
    }
    pressedOutside = false;
  });
}

/**
 * Creates a controller managing the native rules and end-game modal dialogs.
 * @param {{ rulesDialog: HTMLDialogElement, endDialog: HTMLDialogElement, endTitle: HTMLElement, endSubtitle: HTMLElement, endScore: HTMLElement, endRooms: HTMLElement, endSlain: HTMLElement, endHp: HTMLElement }} elements Dialog DOM references.
 * @returns {{ openRules: () => void, showEndSummary: (summary: object) => void, closeEndSummary: () => void }} Modal controller API.
 */
export function createModalController(elements) {
  const { rulesDialog, endDialog } = elements;
  attachClosedByFallback(rulesDialog);

  rulesDialog.addEventListener('close', () => {
    rulesDialog.returnValue = '';
  });
  endDialog.addEventListener('close', () => {
    endDialog.returnValue = '';
  });

  return {
    /**
     * Opens the rules modal dialog in the top layer.
     * @returns {void}
     */
    openRules() {
      if (!rulesDialog.open) {
        rulesDialog.showModal();
      }
      const modalCard = rulesDialog.querySelector('.modal-card');
      if (modalCard) {
        modalCard.scrollTop = 0;
      }
    },
    /**
     * Populates and opens the end-of-run summary modal dialog.
     * @param {{ title: string, subtitle: string, score: number, roomsCleared: number, monstersSlain: number, hpText: string }} summary Final run metrics.
     * @returns {void}
     */
    showEndSummary(summary) {
      elements.endTitle.textContent = summary.title;
      elements.endSubtitle.textContent = summary.subtitle;
      elements.endScore.textContent = String(summary.score);
      elements.endRooms.textContent = String(summary.roomsCleared);
      elements.endSlain.textContent = String(summary.monstersSlain);
      elements.endHp.textContent = summary.hpText;
      if (!endDialog.open) {
        endDialog.showModal();
      }
    },
    /**
     * Closes the end-of-run modal dialog if currently open.
     * @returns {void}
     */
    closeEndSummary() {
      if (endDialog.open) {
        endDialog.close();
      }
    },
  };
}
