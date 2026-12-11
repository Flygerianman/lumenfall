// Keyboard and pointer input. Held keys give a steering vector; one-shot presses (start,
// restart, pause, dash, mute, upgrade picks) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice. The mouse gives
// an aim point in client pixels; the loop converts it into field coordinates.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DASH = 4;
export const ACTION_MUTE = 8;
export const ACTION_PICK_1 = 16;
export const ACTION_PICK_2 = 32;
export const ACTION_PICK_3 = 64;
export const ACTION_CONTINUE = 128;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const DASH = new Set(['ShiftLeft', 'ShiftRight']);
const PAUSE = new Set(['KeyP', 'Escape']);
const PICKS = { Digit1: ACTION_PICK_1, Digit2: ACTION_PICK_2, Digit3: ACTION_PICK_3, Numpad1: ACTION_PICK_1, Numpad2: ACTION_PICK_2, Numpad3: ACTION_PICK_3 };

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let aimX = window.innerWidth / 2;
  let aimY = window.innerHeight / 2;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (DASH.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DASH;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (event.code === 'KeyC') {
      if (!event.repeat) actions |= ACTION_CONTINUE;
    } else if (PICKS[event.code] !== undefined) {
      if (!event.repeat) actions |= PICKS[event.code];
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });
  target.addEventListener('pointermove', (event) => {
    aimX = event.clientX;
    aimY = event.clientY;
  });
  target.addEventListener('pointerdown', (event) => {
    aimX = event.clientX;
    aimY = event.clientY;
    click = { x: event.clientX, y: event.clientY };
    actions |= ACTION_CONFIRM;
  });

  function has(code) {
    return held.has(code);
  }

  return {
    /** Steering vector, -1..1 on each axis, from the held movement keys. */
    move() {
      const x = (has('ArrowRight') || has('KeyD') ? 1 : 0) - (has('ArrowLeft') || has('KeyA') ? 1 : 0);
      const y = (has('ArrowDown') || has('KeyS') ? 1 : 0) - (has('ArrowUp') || has('KeyW') ? 1 : 0);
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.SQRT2;
        return { x: x * inv, y: y * inv };
      }
      return { x, y };
    },
    /** The mouse aim point, in client pixels. */
    aim() {
      return { x: aimX, y: aimY };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The latest pointer press since the last call, in client pixels, or null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
