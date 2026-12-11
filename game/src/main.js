// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between six screens: title, play, upgrade, paused, game over and victory.
//
// ?seed=N fixes the random stream. ?shot=start|play|end|upgrade (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DASH, EVENT_HIT, EVENT_HURT, EVENT_KILL, EVENT_OVER, EVENT_PICKUP_SHIELD, EVENT_SHARD, EVENT_VICTORY, EVENT_WAVE_CLEAR } from './world.js';
import { ACTION_CONFIRM, ACTION_CONTINUE, ACTION_DASH, ACTION_MUTE, ACTION_PAUSE, ACTION_PICK_1, ACTION_PICK_2, ACTION_PICK_3, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_UPGRADE, SCREEN_VICTORY } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { hoverCard: -1 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let hoverCard = -1;
  let accumulator = 0;
  let last = performance.now();

  // The first gesture unlocks the audio: browsers keep it suspended until then.
  let audioUnlocked = false;
  function unlockAudio() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    audio.unlock();
  }
  window.addEventListener('keydown', unlockAudio);
  window.addEventListener('pointerdown', unlockAudio);

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Hold the light through 10 waves.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.gameOver();
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function winGame() {
    screen = SCREEN_VICTORY;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.victory();
    announce(`Victory. You held the light through 10 waves. Score ${world.state.score}.`);
  }

  function pickUpgrade(index) {
    if (world.state.upgrades[index] === undefined) return;
    audio.upgrade();
    world.applyUpgrade(index);
    screen = SCREEN_PLAY;
    announce(`Wave ${world.state.wave}. The void returns.`);
  }

  /** Handle the one-shot presses of this frame; `actions` was taken once by the caller. */
  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        audio.click();
        startGame();
      }
      return;
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
      return;
    }
    if (screen === SCREEN_UPGRADE) {
      if (actions & ACTION_PICK_1) pickUpgrade(0);
      else if (actions & ACTION_PICK_2) pickUpgrade(1);
      else if (actions & ACTION_PICK_3) pickUpgrade(2);
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        audio.click();
        startGame();
      }
      return;
    }
    if (screen === SCREEN_VICTORY) {
      if (actions & ACTION_CONTINUE) {
        world.continueEndless();
        screen = SCREEN_PLAY;
        announce('Endless mode. How long can the light hold?');
      } else if (actions & ACTION_CONFIRM) {
        audio.click();
        startGame();
      }
    }
  }

  function handleClick() {
    const click = input.takeClick();
    if (click === null) return;
    if (screen === SCREEN_UPGRADE) {
      const field = renderer.toField(click.x, click.y);
      const rects = renderer.upgradeCardRects();
      for (let i = 0; i < rects.length; i += 1) {
        const r = rects[i];
        if (field.x >= r.x && field.x <= r.x + r.width && field.y >= r.y && field.y <= r.y + r.height) {
          pickUpgrade(i);
          return;
        }
      }
    }
  }

  function react(events) {
    if (events & EVENT_KILL) audio.explode();
    else if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_SHARD) audio.pickup();
    if (events & EVENT_DASH) audio.dash();
    if (events & EVENT_PICKUP_SHIELD) announce('Shield restored.');
    if (events & EVENT_WAVE_CLEAR) {
      audio.waveClear();
      screen = SCREEN_UPGRADE;
      announce(`Wave ${world.state.wave} cleared. Choose a boon.`);
    } else if (events & EVENT_VICTORY) {
      winGame();
    } else if (events & EVENT_OVER) {
      endGame();
    }
  }

  /** One fixed step; `dashPressed` is a fresh dash press from this frame's input. */
  function step(dashPressed) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, aimX: 0, aimY: 0, dash: false }, true);
      return;
    }
    if (screen === SCREEN_UPGRADE || screen === SCREEN_PAUSED || screen === SCREEN_OVER || screen === SCREEN_VICTORY) {
      world.step(STEP, { mx: 0, my: 0, aimX: 0, aimY: 0, dash: false }, false);
      return;
    }
    const move = input.move();
    const aim = renderer.toField(input.aim().x, input.aim().y);
    const events = world.step(STEP, { mx: move.x, my: move.y, aimX: aim.x, aimY: aim.y, dash: dashPressed }, false);
    react(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    handleClick();
    // Hover highlight on the upgrade cards follows the mouse.
    if (screen === SCREEN_UPGRADE) {
      const field = renderer.toField(input.aim().x, input.aim().y);
      const rects = renderer.upgradeCardRects();
      hoverCard = -1;
      for (let i = 0; i < rects.length; i += 1) {
        const r = rects[i];
        if (field.x >= r.x && field.x <= r.x + r.width && field.y >= r.y && field.y <= r.y + r.height) hoverCard = i;
      }
    } else {
      hoverCard = -1;
    }
    // The dash press belongs to this frame's first step only.
    let firstStep = true;
    while (accumulator >= STEP) {
      step(firstStep && Boolean(actions & ACTION_DASH));
      firstStep = false;
      accumulator -= STEP;
      if (screen !== SCREEN_TITLE && screen !== SCREEN_PLAY) break;
    }
    if (screen === SCREEN_UPGRADE || screen === SCREEN_PAUSED || screen === SCREEN_OVER || screen === SCREEN_VICTORY) accumulator = 0;
    renderer.draw(world.state, screen, best, { hoverCard });
  }

  // Leaving the tab pauses a running game rather than letting the void feed unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A small handle for play-testing: the live state and screen, read-only from outside.
  window.__lumen = {
    get state() { return world.state; },
    get screen() { return screen; },
    get best() { return best; },
  };

  announce('Lumenfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
