// The screenshot scenes behind ?shot=start|play|end|upgrade. Each one plays the real rules
// forward from a fresh world for as long as it takes, steered by a simple autopilot (flee
// what is close, chase the nearest shard, aim at the nearest creature, dash out of trouble),
// so the frame is what a real game looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER, EVENT_WAVE_CLEAR, EVENT_VICTORY, WAVE_UPGRADE, WAVE_VICTORY } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_UPGRADE, SCREEN_VICTORY } from './render.js';

const IDLE = { mx: 0, my: 0, aimX: FIELD.width / 2, aimY: FIELD.height / 2, dash: false };

function nearest(state, pool) {
  let best = null;
  let bestD = Infinity;
  for (const item of pool) {
    if (!item.active) continue;
    const dx = item.x - state.player.x;
    const dy = item.y - state.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return { item: best, dist: Math.sqrt(bestD) };
}

/**
 * One step of autopilot. `style` is 'survive' (dodge, collect, dash clear of trouble) or
 * 'reckless' (stand still and keep firing, as a doomed player does).
 */
function autopilot(state, style) {
  const foe = nearest(state, state.enemies);
  const shard = nearest(state, state.shards);
  let mx = 0;
  let my = 0;
  let dash = false;
  if (style === 'survive') {
    if (foe.item !== null && foe.dist < 150) {
      // Flee, blended with a pull toward the middle so the ship never hugs a corner.
      const dx = state.player.x - foe.item.x;
      const dy = state.player.y - foe.item.y;
      const d = Math.hypot(dx, dy) || 1;
      const cx = FIELD.width / 2 - state.player.x;
      const cy = FIELD.height / 2 - state.player.y;
      const cd = Math.hypot(cx, cy) || 1;
      const fx = (dx / d) * 0.75 + (cx / cd) * 0.45;
      const fy = (dy / d) * 0.75 + (cy / cd) * 0.45;
      const fd = Math.hypot(fx, fy) || 1;
      mx = fx / fd;
      my = fy / fd;
      if (foe.dist < 95 && state.player.dashCooldown <= 0) dash = true;
    } else if (shard.item !== null) {
      const dx = shard.item.x - state.player.x;
      const dy = shard.item.y - state.player.y;
      const d = Math.hypot(dx, dy) || 1;
      mx = dx / d;
      my = dy / d;
    } else {
      // Drift back toward the middle of the arena.
      const dx = FIELD.width / 2 - state.player.x;
      const dy = FIELD.height / 2 - state.player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 60) {
        mx = dx / d;
        my = dy / d;
      }
    }
  }
  const aim = foe.item !== null
    ? { x: foe.item.x, y: foe.item.y }
    : { x: FIELD.width / 2 + 200, y: FIELD.height / 2 - 100 };
  return { mx, my, aimX: aim.x, aimY: aim.y, dash };
}

function runSteps(world, seconds, inputFn) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, inputFn(world.state), false);
    if (events & EVENT_OVER) return events;
    if (events & EVENT_VICTORY) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play, end, upgrade; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end' && name !== 'upgrade') {
    for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, IDLE, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'upgrade') {
    // Play wave 1 to its clear, then hold on the upgrade choice.
    for (let i = 0; i < 150 / STEP; i += 1) {
      const events = world.step(STEP, autopilot(world.state, 'survive'), false);
      if (world.state.waveState === WAVE_UPGRADE) break;
      if (events & EVENT_OVER) break;
    }
    return { screen: world.state.waveState === WAVE_UPGRADE ? SCREEN_UPGRADE : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // Earn a real score first, then stop dodging and let the void take the ship. A cleared
    // wave offers a boon: take the first card so the game keeps going.
    let dead = false;
    for (let i = 0; i < 90 / STEP && !dead; i += 1) {
      const events = world.step(STEP, autopilot(world.state, 'survive'), false);
      if (world.state.waveState === WAVE_UPGRADE) world.applyUpgrade(0);
      if (events & EVENT_OVER) dead = true;
      if (world.state.wave >= 3) break;
    }
    if (!dead) {
      for (let i = 0; i < 240 / STEP && !dead; i += 1) {
        const events = world.step(STEP, autopilot(world.state, 'reckless'), false);
        if (world.state.waveState === WAVE_UPGRADE) world.applyUpgrade(0);
        if (events & EVENT_OVER) dead = true;
      }
    }
    return { screen: dead ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // Play: reach wave 3 mid-fight, with creatures, bullets and shards on the field. A cleared
  // wave offers a boon: take the first card so the game keeps going.
  for (let i = 0; i < 150 / STEP; i += 1) {
    world.step(STEP, autopilot(world.state, 'survive'), false);
    if (world.state.waveState === WAVE_UPGRADE) world.applyUpgrade(0);
    if (world.state.wave >= 3) {
      let alive = 0;
      let flying = 0;
      for (const e of world.state.enemies) if (e.active) alive += 1;
      for (const b of world.state.bullets) if (b.active) flying += 1;
      if (alive >= 6 && flying >= 4) break;
    }
  }
  return { screen: SCREEN_PLAY, best: world.state.score };
}
