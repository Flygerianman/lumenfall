// The game's rules and state, with no drawing and no browser in it: the light-ship, the
// waves of void creatures, bullets, shards, particles, score, upgrades and the win. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react
// (sounds, announcements) without the world knowing about screens or sound. Nothing here
// allocates after createWorld returns: every pool is fixed at boot.
import { BULLET, ENEMY, FIELD, PLAYER, SHARD, UPGRADES, WAVE_CLEAR, WIN_WAVE } from './config.js';
import { createPlayer } from './player.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_SHARD = 4;
export const EVENT_WAVE_CLEAR = 8;
export const EVENT_OVER = 16;
export const EVENT_VICTORY = 32;
export const EVENT_DASH = 64;
export const EVENT_PICKUP_SHIELD = 128;
export const EVENT_HURT = 256;

export const WAVE_FIGHT = 'fight';
export const WAVE_UPGRADE = 'upgrade';
export const WAVE_VICTORY = 'victory';

const WAVE_SUBS = [
  'The void stirs',
  'They come faster now',
  'The dark thickens',
  'Hold the line',
  'Something big approaches',
  'The void will not stop',
  'Stay in the light',
  'They hunger for your light',
  'The swarm grows bolder',
  'Hold the light — the last wave',
];

const POOLS = { enemy: 40, bullet: 128, enemyBullet: 48, shard: 96, particle: 256, popup: 32 };

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const { player, reset: resetPlayer, update: updatePlayer, takeHit } = createPlayer();
  const enemies = [];
  for (let i = 0; i < POOLS.enemy; i += 1) {
    enemies.push({ active: false, kind: 'mote', x: 0, y: 0, vx: 0, vy: 0, radius: 10, health: 1, maxHealth: 1, speed: 0, score: 0, shards: 0, shotTimer: 0, orbit: 0, wobble: 0, flash: 0 });
  }
  const bullets = [];
  for (let i = 0; i < POOLS.bullet; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 4, damage: 1 });
  const enemyBullets = [];
  for (let i = 0; i < POOLS.enemyBullet; i += 1) enemyBullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: BULLET.enemyRadius });
  const shards = [];
  for (let i = 0; i < POOLS.shard; i += 1) shards.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, value: SHARD.score, life: 0 });
  const particles = [];
  for (let i = 0; i < POOLS.particle; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff' });
  const popups = [];
  for (let i = 0; i < POOLS.popup; i += 1) popups.push({ active: false, x: 0, y: 0, text: '', life: 0, maxLife: 1, color: '#ffffff', size: 18 });
  const stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, size: 0.6 + random() * 1.6, phase: random() * Math.PI * 2 });
  }

  const state = {
    player, enemies, bullets, enemyBullets, shards, particles, popups, stars,
    score: 0, wave: 1, kills: 0, shardsCollected: 0, hostiles: 0,
    waveState: WAVE_FIGHT, spawnQueue: [], spawnTimer: 0,
    upgrades: [], banner: { text: '', sub: '', timer: 0, max: 1 },
    shake: 0, flash: 0, time: 0, victoryShown: false, endless: false, dead: false,
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function burst(x, y, color, count, speed, size) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.maxLife = 0.35 + random() * 0.45;
      p.life = p.maxLife;
      p.size = size * (0.6 + random() * 0.8);
      p.color = color;
    }
  }

  function popup(x, y, text, color, size) {
    const p = free(popups);
    if (p === null) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.text = text;
    p.maxLife = 1.1;
    p.life = p.maxLife;
    p.color = color;
    p.size = size || 18;
  }

  function dropShards(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      const s = free(shards);
      if (s === null) return;
      const angle = random() * Math.PI * 2;
      const v = 60 + random() * 140;
      s.active = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(angle) * v;
      s.vy = Math.sin(angle) * v;
      s.value = SHARD.score;
      s.life = SHARD.lifetime;
    }
  }

  function spawnEnemy(kind) {
    const e = free(enemies);
    if (e === null) return;
    const def = ENEMY[kind];
    const edge = Math.floor(random() * 4);
    const m = 30;
    if (edge === 0) { e.x = random() * FIELD.width; e.y = -m; }
    else if (edge === 1) { e.x = FIELD.width + m; e.y = random() * FIELD.height; }
    else if (edge === 2) { e.x = random() * FIELD.width; e.y = FIELD.height + m; }
    else { e.x = -m; e.y = random() * FIELD.height; }
    e.active = true;
    e.kind = kind;
    e.radius = def.radius;
    e.health = def.health;
    e.maxHealth = def.health;
    e.speed = def.speed * (1 + (state.wave - 1) * 0.03);
    e.score = def.score;
    e.shards = def.shards;
    e.vx = 0;
    e.vy = 0;
    e.shotTimer = (def.shotInterval || 0) * (0.5 + random() * 0.5);
    e.orbit = random() * Math.PI * 2;
    e.wobble = random() * Math.PI * 2;
    e.flash = 0;
  }

  function buildSpawnQueue(wave) {
    const queue = [];
    const add = (kind, n) => { for (let i = 0; i < n; i += 1) queue.push(kind); };
    add('mote', 4 + wave);
    if (wave >= 2) add('hunter', Math.min(1 + wave, 10));
    if (wave >= 3) add('splitter', Math.floor(wave / 2));
    if (wave >= 4) add('weaver', Math.floor(wave / 2));
    if (wave % 5 === 0) add('gloomlord', 1);
    // Shuffle, so the wave never arrives in one predictable clump.
    for (let i = queue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = queue[i];
      queue[i] = queue[j];
      queue[j] = tmp;
    }
    return queue;
  }

  function startWave(wave) {
    state.wave = wave;
    state.spawnQueue = buildSpawnQueue(wave);
    state.spawnTimer = 0.6;
    state.waveState = WAVE_FIGHT;
    state.banner.text = `WAVE ${wave}`;
    state.banner.sub = WAVE_SUBS[(wave - 1) % WAVE_SUBS.length];
    state.banner.timer = 2.2;
    state.banner.max = 2.2;
  }

  function offerUpgrades() {
    const pool = UPGRADES.filter((u) => !(u.id === 'repair' && player.health >= player.maxHealth));
    const picks = [];
    while (picks.length < 3 && pool.length > 0) {
      const index = Math.floor(random() * pool.length);
      picks.push(pool.splice(index, 1)[0]);
    }
    state.upgrades = picks;
  }

  function applyUpgrade(index) {
    const choice = state.upgrades[index];
    if (!choice) return;
    choice.apply(player);
    state.upgrades = [];
    startWave(state.wave + 1);
  }

  function continueEndless() {
    state.endless = true;
    state.waveState = WAVE_FIGHT;
    startWave(state.wave + 1);
  }

  function reset() {
    resetPlayer();
    for (const pool of [enemies, bullets, enemyBullets, shards, particles, popups]) {
      for (const item of pool) item.active = false;
    }
    state.score = 0;
    state.kills = 0;
    state.shardsCollected = 0;
    state.shake = 0;
    state.flash = 0;
    state.time = 0;
    state.victoryShown = false;
    state.endless = false;
    state.dead = false;
    state.upgrades = [];
    startWave(1);
    state.hostiles = enemiesLeft();
  }

  function killEnemy(e) {
    e.active = false;
    state.kills += 1;
    state.score += e.score;
    popup(e.x, e.y, `+${e.score}`, '#ffe9a3', 18);
    const colors = { mote: '#b06cff', hunter: '#ff5d8f', splitter: '#c86bff', weaver: '#7d6bff', gloomlord: '#ff3d5e' };
    burst(e.x, e.y, colors[e.kind] || '#ffffff', e.kind === 'gloomlord' ? 40 : 14, 260, 3.5);
    dropShards(e.x, e.y, e.shards);
    if (e.kind === 'splitter') {
      for (let i = 0; i < 2; i += 1) {
        const m = free(enemies);
        if (m === null) break;
        const def = ENEMY.mote;
        m.active = true;
        m.kind = 'mote';
        m.x = e.x + (random() - 0.5) * 30;
        m.y = e.y + (random() - 0.5) * 30;
        m.radius = def.radius;
        m.health = 1;
        m.maxHealth = 1;
        m.speed = def.speed * 1.2;
        m.score = def.score;
        m.shards = 0;
        m.vx = 0;
        m.vy = 0;
        m.flash = 0;
      }
    }
    if (e.kind === 'gloomlord') {
      state.shake = Math.max(state.shake, 16);
      burst(e.x, e.y, '#ffffff', 24, 380, 4);
    }
  }

  function stepEnemy(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (e.flash > 0) e.flash -= dt;
    if (e.kind === 'mote') {
      const wob = Math.sin(state.time * 3 + e.wobble) * 0.6;
      const nx = dx / d;
      const ny = dy / d;
      e.vx = (nx - ny * wob) * e.speed;
      e.vy = (ny + nx * wob) * e.speed;
    } else if (e.kind === 'hunter') {
      e.vx += ((dx / d) * e.speed - e.vx) * Math.min(1, 3 * dt);
      e.vy += ((dy / d) * e.speed - e.vy) * Math.min(1, 3 * dt);
    } else if (e.kind === 'splitter') {
      e.vx = (dx / d) * e.speed;
      e.vy = (dy / d) * e.speed;
    } else if (e.kind === 'weaver') {
      e.orbit += dt * 0.9;
      const tx = player.x + Math.cos(e.orbit) * 260;
      const ty = player.y + Math.sin(e.orbit) * 260;
      e.vx = (tx - e.x) * 1.6;
      e.vy = (ty - e.y) * 1.6;
      e.shotTimer -= dt;
      if (e.shotTimer <= 0 && d < 520) {
        e.shotTimer = ENEMY.weaver.shotInterval * (0.8 + random() * 0.4);
        const b = free(enemyBullets);
        if (b !== null) {
          b.active = true;
          b.x = e.x;
          b.y = e.y;
          b.vx = (dx / d) * BULLET.enemySpeed;
          b.vy = (dy / d) * BULLET.enemySpeed;
          b.radius = BULLET.enemyRadius;
        }
      }
    } else if (e.kind === 'gloomlord') {
      e.vx = (dx / d) * e.speed;
      e.vy = (dy / d) * e.speed;
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
  }

  function fireBullet(x, y, angle) {
    const b = free(bullets);
    if (b === null) return;
    b.active = true;
    b.x = x;
    b.y = y;
    b.vx = Math.cos(angle) * PLAYER.bulletSpeed;
    b.vy = Math.sin(angle) * PLAYER.bulletSpeed;
    b.radius = PLAYER.bulletRadius;
    b.damage = player.damage;
  }

  /**
   * One fixed step. `input` is {mx, my, aimX, aimY, dash}; with `harmless` set (the title
   * screen's backdrop) the void drifts but nothing fights and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.time += dt;
    if (state.banner.timer > 0) state.banner.timer -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.2);

    // Particles and popups drift on even when the fight is paused for a choice.
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
      else p.y -= 26 * dt;
    }

    if (harmless) {
      // Title backdrop: a few motes wander the arena, nothing else.
      let count = 0;
      for (const e of enemies) if (e.active) count += 1;
      if (count < 6 && random() < dt * 1.2) spawnEnemy('mote');
      for (const e of enemies) {
        if (!e.active) continue;
        e.x += e.vx * dt || 0;
        e.y += e.vy * dt;
        if (e.vx === 0 && e.vy === 0) {
          const a = random() * Math.PI * 2;
          e.vx = Math.cos(a) * 40;
          e.vy = Math.sin(a) * 40;
        }
        if (e.x < -40) e.x = FIELD.width + 40;
        if (e.x > FIELD.width + 40) e.x = -40;
        if (e.y < -40) e.y = FIELD.height + 40;
        if (e.y > FIELD.height + 40) e.y = -40;
      }
      player.angle += dt * 0.4;
      player.y = FIELD.height / 2 + Math.sin(state.time * 0.8) * 12;
      return 0;
    }

    if (state.dead) return 0;
    if (state.waveState !== WAVE_FIGHT) return 0;

    updatePlayer(dt, { x: input.mx, y: input.my }, { x: input.aimX, y: input.aimY }, input.dash, fireBullet);
    if (player.justDashed) events |= EVENT_DASH;

    // Spawn the wave's queue, a few at a time.
    if (state.spawnQueue.length > 0) {
      let alive = 0;
      for (const e of enemies) if (e.active) alive += 1;
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && alive < 26) {
        spawnEnemy(state.spawnQueue.shift());
        state.spawnTimer = Math.max(0.22, 0.85 - state.wave * 0.05);
      }
    }

    for (const e of enemies) if (e.active) stepEnemy(e, dt);

    for (const b of bullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) { b.active = false; continue; }
      for (const e of enemies) {
        if (!e.active) continue;
        if (dist2(b.x, b.y, e.x, e.y) < (b.radius + e.radius) * (b.radius + e.radius)) {
          b.active = false;
          e.health -= b.damage;
          e.flash = 0.09;
          burst(b.x, b.y, '#ffd76a', 3, 140, 2.5);
          if (e.health <= 0) {
            killEnemy(e);
            events |= EVENT_KILL;
          } else {
            events |= EVENT_HIT;
          }
          break;
        }
      }
    }

    for (const b of enemyBullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) { b.active = false; continue; }
      if (dist2(b.x, b.y, player.x, player.y) < (b.radius + player.radius) * (b.radius + player.radius)) {
        b.active = false;
        const result = takeHit(1);
        if (result === 'dead') {
          state.dead = true;
          events |= EVENT_OVER;
          burst(player.x, player.y, '#ffe9a3', 40, 340, 4);
          state.shake = 18;
          state.flash = 1;
          return events;
        }
        if (result === 'hull') {
          state.flash = 0.55;
          state.shake = Math.max(state.shake, 13);
          events |= EVENT_HURT;
        } else if (result === 'shield') {
          burst(player.x, player.y, '#7df9d4', 10, 200, 3);
          events |= EVENT_HIT;
        }
      }
    }

    for (const e of enemies) {
      if (!e.active) continue;
      if (dist2(e.x, e.y, player.x, player.y) < (e.radius + player.radius) * (e.radius + player.radius)) {
        const result = takeHit(ENEMY[e.kind].damage);
        if (result === 'dead') {
          state.dead = true;
          events |= EVENT_OVER;
          burst(player.x, player.y, '#ffe9a3', 40, 340, 4);
          state.shake = 18;
          state.flash = 1;
          return events;
        }
        if (result === 'hull') {
          state.flash = 0.55;
          state.shake = Math.max(state.shake, 13);
          events |= EVENT_HURT;
        } else if (result === 'shield') {
          burst(player.x, player.y, '#7df9d4', 10, 200, 3);
          events |= EVENT_HIT;
        }
        // The creature spends itself on the hull: weak ones die, the gloomlord endures.
        e.health -= 1;
        if (e.health <= 0) {
          killEnemy(e);
          events |= EVENT_KILL;
        }
      }
    }

    for (const s of shards) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { s.active = false; continue; }
      const d2 = dist2(s.x, s.y, player.x, player.y);
      const magnet = player.pickupRadius * 2.4;
      if (d2 < magnet * magnet) {
        const d = Math.sqrt(d2) || 1;
        const pull = PLAYER.shardMagnet * (1 - d / magnet);
        s.vx += ((player.x - s.x) / d) * pull * dt * 4;
        s.vy += ((player.y - s.y) / d) * pull * dt * 4;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.96;
      s.vy *= 0.96;
      if (d2 < (player.radius + SHARD.radius + 6) * (player.radius + SHARD.radius + 6)) {
        s.active = false;
        state.score += s.value;
        state.shardsCollected += 1;
        burst(s.x, s.y, '#7df9d4', 4, 120, 2.5);
        events |= EVENT_SHARD;
        if (state.shardsCollected % 20 === 0 && player.maxShield > 0 && player.shield < player.maxShield) {
          player.shield += 1;
          popup(player.x, player.y - 30, 'SHIELD +1', '#7df9d4', 20);
          events |= EVENT_PICKUP_SHIELD;
        }
      }
    }

    // Dash trail: a fading ghost of the ship while it dashes.
    if (player.dashing) {
      const p = free(particles);
      if (p !== null) {
        p.active = true;
        p.x = player.x;
        p.y = player.y;
        p.vx = 0;
        p.vy = 0;
        p.maxLife = 0.3;
        p.life = 0.3;
        p.size = player.radius * 0.9;
        p.color = '#ffe9a3';
      }
    }

    // Wave cleared: the queue is spent and nothing hostile is left alive.
    if (state.spawnQueue.length === 0) {
      let alive = false;
      for (const e of enemies) if (e.active) { alive = true; break; }
      if (!alive) {
        const bonus = WAVE_CLEAR.base + WAVE_CLEAR.perWave * state.wave;
        state.score += bonus;
        popup(FIELD.width / 2, FIELD.height / 2 - 80, `WAVE BONUS +${bonus}`, '#f2c94c', 24);
        if (state.wave >= WIN_WAVE && !state.victoryShown && !state.endless) {
          state.victoryShown = true;
          state.waveState = WAVE_VICTORY;
          return events | EVENT_VICTORY;
        }
        state.waveState = WAVE_UPGRADE;
        offerUpgrades();
        state.hostiles = enemiesLeft();
        return events | EVENT_WAVE_CLEAR;
      }
    }
    state.hostiles = enemiesLeft();
    return events;
  }

  function enemiesLeft() {
    let alive = 0;
    for (const e of enemies) if (e.active) alive += 1;
    return state.spawnQueue.length + alive;
  }

  reset();
  return { state, reset, step, startWave, applyUpgrade, continueEndless, enemiesLeft };
}
