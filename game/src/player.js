// The light-ship: where it is, how it moves, its dash, its gun and its upgrades. The player
// knows nothing about enemies or the screen; the world hands it the frame's input and the
// bullets it fires, and tells it when it is hit.
import { FIELD, PLAYER } from './config.js';

export function createPlayer() {
  const player = {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: PLAYER.radius,
    health: PLAYER.maxHealth,
    maxHealth: PLAYER.maxHealth,
    shield: 0,
    maxShield: 0,
    fireTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashCooldownMax: PLAYER.dashCooldown,
    invulnerable: 0,
    speed: PLAYER.speed,
    fireInterval: PLAYER.fireInterval,
    damage: PLAYER.damage,
    shots: 1,
    pickupRadius: PLAYER.pickupRadius,
    dashing: false,
    justDashed: false,
    thrust: 0,
  };

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0;
    player.vy = 0;
    player.angle = -Math.PI / 2;
    player.health = PLAYER.maxHealth;
    player.shield = 0;
    player.maxShield = 0;
    player.fireTimer = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.invulnerable = 0;
    player.speed = PLAYER.speed;
    player.fireInterval = PLAYER.fireInterval;
    player.damage = PLAYER.damage;
    player.shots = 1;
    player.pickupRadius = PLAYER.pickupRadius;
    player.dashing = false;
    player.justDashed = false;
    player.thrust = 0;
  }

  /**
   * One step. `move` is the steering vector (-1..1), `aim` the aim point in field coordinates,
   * `dash` a fresh dash press. `fire` is called with the muzzle position and angle for every
   * bullet this step; it returns the number of bullets the gun should loose, which the world
   * turns into bullets. Returns true while the dash is active (for the trail effect).
   */
  function update(dt, move, aim, dash, fire) {
    player.angle = Math.atan2(aim.y - player.y, aim.x - player.x);
    player.justDashed = false;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);

    if (dash && player.dashCooldown <= 0 && player.dashTimer <= 0) {
      player.dashTimer = PLAYER.dashTime;
      player.dashCooldown = player.dashCooldownMax;
      player.invulnerable = Math.max(player.invulnerable, PLAYER.dashTime + 0.05);
      player.justDashed = true;
    }
    player.dashing = player.dashTimer > 0;
    if (player.dashing) player.dashTimer -= dt;

    const thrust = player.dashing ? PLAYER.dashSpeed : player.speed;
    const tx = move.x * thrust;
    const ty = move.y * thrust;
    const rate = player.dashing ? 18 : PLAYER.accel / thrust;
    player.vx += (tx - player.vx) * Math.min(1, rate * dt);
    player.vy += (ty - player.vy) * Math.min(1, rate * dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    // The arena walls hold the ship, softly: it stops at the edge, it never leaves.
    if (player.x < player.radius) { player.x = player.radius; player.vx = Math.max(0, player.vx); }
    if (player.x > FIELD.width - player.radius) { player.x = FIELD.width - player.radius; player.vx = Math.min(0, player.vx); }
    if (player.y < player.radius) { player.y = player.radius; player.vy = Math.max(0, player.vy); }
    if (player.y > FIELD.height - player.radius) { player.y = FIELD.height - player.radius; player.vy = Math.min(0, player.vy); }
    player.thrust = Math.hypot(player.vx, player.vy) / player.speed;

    player.fireTimer -= dt;
    if (player.fireTimer <= 0) {
      player.fireTimer += player.fireInterval;
      const spread = 0.13;
      const count = player.shots;
      for (let i = 0; i < count; i += 1) {
        const offset = count === 1 ? 0 : (i - (count - 1) / 2) * spread;
        fire(player.x + Math.cos(player.angle) * (player.radius + 6), player.y + Math.sin(player.angle) * (player.radius + 6), player.angle + offset);
      }
    }
    return player.dashing;
  }

  /**
   * A hit lands on the ship. The shield takes it first; then the hull. Returns 'shield',
   * 'hull' or 'dead'.
   */
  function takeHit(damage) {
    if (player.invulnerable > 0 || player.dashing) return 'none';
    if (player.shield > 0) {
      player.shield -= 1;
      player.invulnerable = PLAYER.invulnerable;
      return 'shield';
    }
    player.health -= damage;
    player.invulnerable = PLAYER.invulnerable;
    if (player.health <= 0) {
      player.health = 0;
      return 'dead';
    }
    return 'hull';
  }

  reset();
  return { player, reset, update, takeHit };
}
