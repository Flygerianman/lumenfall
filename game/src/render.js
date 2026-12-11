// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The look is neon on dark: additive glows for bullets and shards, flat bold shapes
// for the void creatures, canvas text for the HUD and the panels.
import { FIELD, FONT, PALETTE, WIN_WAVE } from './config.js';
import { WAVE_UPGRADE, WAVE_VICTORY } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_UPGRADE = 'upgrade';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_VICTORY = 'victory';

const CARD = { width: 300, height: 196, gap: 24, top: 300 };
const PANEL = { width: 640, line: 34 };
const SHARD_R = 8;

function starPoints(cx, cy, outer, inner, points, rotation) {
  const path = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rotation + (i * Math.PI) / points;
    path.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return path;
}

function tracePath(context, points) {
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) context.lineTo(points[i][0], points[i][1]);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  const vignette = { gradient: null };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    vignette.gradient = null;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    // Only set the baseline when the caller names one: drawHud sets 'top' once and every
    // text call in it inherits it, while the panels set 'alphabetic' for themselves.
    if (baseline !== undefined) context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function drawBackground(state) {
    context.fillStyle = PALETTE.arena;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Nebula blobs: three soft washes of colour, fixed in the arena.
    context.globalCompositeOperation = 'lighter';
    const blobs = [
      [300, 180, 260, 'rgba(125, 107, 255, 0.10)'],
      [980, 520, 300, 'rgba(255, 93, 143, 0.07)'],
      [900, 140, 220, 'rgba(125, 249, 212, 0.06)'],
    ];
    for (const [x, y, r, color] of blobs) {
      const g = context.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = g;
      context.fillRect(x - r, y - r, r * 2, r * 2);
    }
    context.globalCompositeOperation = 'source-over';
    // Stars, twinkling on the world's clock.
    for (const s of state.stars) {
      const a = 0.35 + 0.35 * Math.sin(state.time * 1.5 + s.phase);
      context.globalAlpha = a;
      context.fillStyle = PALETTE.star;
      context.fillRect(s.x, s.y, s.size, s.size);
    }
    context.globalAlpha = 1;
    // Grid, faint, every 80 px.
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 80; x < FIELD.width; x += 80) { context.moveTo(x, 0); context.lineTo(x, FIELD.height); }
    for (let y = 80; y < FIELD.height; y += 80) { context.moveTo(0, y); context.lineTo(FIELD.width, y); }
    context.stroke();
    context.strokeStyle = PALETTE.gridBright;
    context.strokeRect(0.5, 0.5, FIELD.width - 1, FIELD.height - 1);
  }

  function drawShards(state) {
    context.globalCompositeOperation = 'lighter';
    for (const s of state.shards) {
      if (!s.active) continue;
      const pulse = 0.75 + 0.25 * Math.sin(state.time * 6 + s.x);
      context.globalAlpha = pulse;
      context.fillStyle = PALETTE.shard;
      tracePath(context, starPoints(s.x, s.y, SHARD_R, SHARD_R * 0.45, 4, state.time * 2));
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = PALETTE.shardCore;
      context.beginPath();
      context.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalCompositeOperation = 'source-over';
  }

  function drawEnemies(state) {
    for (const e of state.enemies) {
      if (!e.active) continue;
      const flash = e.flash > 0;
      const body = flash ? '#ffffff' : { mote: PALETTE.mote, hunter: PALETTE.hunter, splitter: PALETTE.splitter, weaver: PALETTE.weaver, gloomlord: PALETTE.gloomlord }[e.kind];
      if (e.kind === 'mote') {
        context.fillStyle = body;
        tracePath(context, starPoints(e.x, e.y, e.radius, e.radius * 0.45, 4, state.time * 2 + e.wobble));
        context.fill();
      } else if (e.kind === 'hunter') {
        const a = Math.atan2(state.player.y - e.y, state.player.x - e.x);
        context.fillStyle = body;
        context.beginPath();
        context.moveTo(e.x + Math.cos(a) * e.radius * 1.3, e.y + Math.sin(a) * e.radius * 1.3);
        context.lineTo(e.x + Math.cos(a + 2.5) * e.radius, e.y + Math.sin(a + 2.5) * e.radius);
        context.lineTo(e.x + Math.cos(a - 2.5) * e.radius, e.y + Math.sin(a - 2.5) * e.radius);
        context.closePath();
        context.fill();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(e.x + Math.cos(a) * e.radius * 0.3, e.y + Math.sin(a) * e.radius * 0.3, 3, 0, Math.PI * 2);
        context.fill();
      } else if (e.kind === 'splitter') {
        context.fillStyle = body;
        tracePath(context, starPoints(e.x, e.y, e.radius, e.radius * 0.78, 6, state.time * 0.8));
        context.fill();
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.globalAlpha = 0.6;
        context.beginPath();
        context.arc(e.x, e.y, e.radius * 0.45, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 1;
      } else if (e.kind === 'weaver') {
        context.fillStyle = body;
        context.beginPath();
        context.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = PALETTE.orb;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(e.x, e.y, e.radius + 7, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(e.x + Math.cos(e.orbit * 2) * (e.radius + 7), e.y + Math.sin(e.orbit * 2) * (e.radius + 7), 3, 0, Math.PI * 2);
        context.fill();
      } else {
        // Gloomlord: a big spiked maw with a pulsing ring and a health bar.
        const pulse = 1 + 0.06 * Math.sin(state.time * 4);
        context.fillStyle = body;
        tracePath(context, starPoints(e.x, e.y, e.radius * pulse, e.radius * 0.55, 9, state.time * 0.5));
        context.fill();
        context.fillStyle = '#1a0508';
        context.beginPath();
        context.arc(e.x, e.y, e.radius * 0.45, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(e.x, e.y, e.radius * 0.16, 0, Math.PI * 2);
        context.fill();
        const bw = 90;
        context.fillStyle = '#2a0a12';
        context.fillRect(e.x - bw / 2, e.y - e.radius - 22, bw, 7);
        context.fillStyle = PALETTE.gloomlord;
        context.fillRect(e.x - bw / 2, e.y - e.radius - 22, bw * (e.health / e.maxHealth), 7);
      }
      if (e.maxHealth > 1 && e.kind !== 'gloomlord') {
        const bw = e.radius * 2;
        context.fillStyle = '#1a1026';
        context.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw, 4);
        context.fillStyle = body;
        context.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw * (e.health / e.maxHealth), 4);
      }
    }
  }

  function drawBullets(state) {
    context.globalCompositeOperation = 'lighter';
    for (const b of state.bullets) {
      if (!b.active) continue;
      context.fillStyle = PALETTE.bullet;
      context.beginPath();
      context.arc(b.x, b.y, b.radius + 2.5, 0, Math.PI * 2);
      context.globalAlpha = 0.35;
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = '#fff7d6';
      context.beginPath();
      context.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      context.fill();
    }
    for (const b of state.enemyBullets) {
      if (!b.active) continue;
      context.fillStyle = PALETTE.orb;
      context.beginPath();
      context.arc(b.x, b.y, b.radius + 2, 0, Math.PI * 2);
      context.globalAlpha = 0.4;
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = '#f3d8ff';
      context.beginPath();
      context.arc(b.x, b.y, b.radius - 1.5, 0, Math.PI * 2);
      context.fill();
    }
    context.globalCompositeOperation = 'source-over';
  }

  function drawParticles(state) {
    context.globalCompositeOperation = 'lighter';
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
  }

  function drawPlayer(state) {
    const p = state.player;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 12) % 2 === 0) return; // Blink while invulnerable.
    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.angle);
    context.globalCompositeOperation = 'lighter';
    context.fillStyle = 'rgba(255, 233, 163, 0.25)';
    context.beginPath();
    context.arc(0, 0, p.radius + 10, 0, Math.PI * 2);
    context.fill();
    context.globalCompositeOperation = 'source-over';
    // The dart: a bright hull, a darker wing pair, a white-hot core.
    context.fillStyle = '#c98f1b';
    context.beginPath();
    context.moveTo(-p.radius * 0.8, -p.radius * 0.9);
    context.lineTo(p.radius * 0.4, 0);
    context.lineTo(-p.radius * 0.8, p.radius * 0.9);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(p.radius * 1.4, 0);
    context.lineTo(-p.radius * 0.7, -p.radius * 0.62);
    context.lineTo(-p.radius * 0.35, 0);
    context.lineTo(-p.radius * 0.7, p.radius * 0.62);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(p.radius * 0.25, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    if (p.shield > 0) {
      context.strokeStyle = 'rgba(125, 249, 212, 0.85)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, p.radius + 9, 0, Math.PI * 2);
      context.stroke();
    }
    // Engine flare when thrusting.
    if (p.thrust > 0.25) {
      context.globalCompositeOperation = 'lighter';
      context.fillStyle = 'rgba(255, 180, 80, 0.8)';
      const back = p.angle + Math.PI;
      const fx = p.x + Math.cos(back) * (p.radius + 4);
      const fy = p.y + Math.sin(back) * (p.radius + 4);
      context.beginPath();
      context.arc(fx, fy, 3 + p.thrust * 4, 0, Math.PI * 2);
      context.fill();
      context.globalCompositeOperation = 'source-over';
    }
  }

  function drawPopups(state) {
    context.textBaseline = 'alphabetic';
    for (const p of state.popups) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      text(p.text, p.x, p.y, p.size, p.color, 'center');
    }
    context.globalAlpha = 1;
  }

  function drawHud(state, best) {
    context.textBaseline = 'top';
    text(`SCORE ${state.score}`, 24, 18, 28, PALETTE.text, 'left');
    text(`BEST ${Math.max(best, state.score)}`, 24, 50, 16, PALETTE.muted, 'left');
    const waveLabel = state.endless ? `WAVE ${state.wave} — ENDLESS` : `WAVE ${state.wave} / ${WIN_WAVE}`;
    text(waveLabel, FIELD.width / 2, 18, 28, PALETTE.text, 'center');
    text(`HOSTILES ${state.hostiles}`, FIELD.width / 2, 50, 16, PALETTE.muted, 'center');
    // Shards, top right.
    context.fillStyle = PALETTE.shard;
    tracePath(context, starPoints(FIELD.width - 118, 34, 9, 4, 4, 0.6));
    context.fill();
    text(`${state.shardsCollected}`, FIELD.width - 100, 18, 28, PALETTE.text, 'left');
    // Hull hearts, bottom left.
    for (let i = 0; i < state.player.maxHealth; i += 1) {
      const x = 34 + i * 34;
      const y = FIELD.height - 34;
      context.fillStyle = i < state.player.health ? PALETTE.danger : '#2a1420';
      context.beginPath();
      context.arc(x - 5, y - 3, 7, 0, Math.PI * 2);
      context.arc(x + 5, y - 3, 7, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(x - 11, y - 1);
      context.lineTo(x + 11, y - 1);
      context.lineTo(x, y + 10);
      context.closePath();
      context.fill();
    }
    // Shield pips beside the hearts.
    for (let i = 0; i < state.player.maxShield; i += 1) {
      const x = 34 + state.player.maxHealth * 34 + 12 + i * 22;
      context.strokeStyle = i < state.player.shield ? PALETTE.heal : '#22303a';
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(x, FIELD.height - 32, 8, 0, Math.PI * 2);
      context.stroke();
    }
    // Dash meter, bottom right.
    const dashFrac = 1 - state.player.dashCooldown / Math.max(0.01, state.player.dashCooldownMax);
    const bw = 180;
    const bx = FIELD.width - 24 - bw;
    const by = FIELD.height - 40;
    context.fillStyle = '#1a2036';
    context.fillRect(bx, by, bw, 10);
    context.fillStyle = dashFrac >= 1 ? PALETTE.gold : PALETTE.player;
    context.fillRect(bx, by, bw * dashFrac, 10);
    text(dashFrac >= 1 ? 'DASH READY — SPACE' : 'DASH…', FIELD.width - 24, by - 22, 14, PALETTE.muted, 'right');
    // Wave banner, fading in the middle of the field.
    if (state.banner.timer > 0) {
      const a = Math.min(1, state.banner.timer / (state.banner.max * 0.5));
      context.globalAlpha = a;
      text(state.banner.text, FIELD.width / 2, 246, 54, PALETTE.text, 'center', 'alphabetic');
      text(state.banner.sub, FIELD.width / 2, 286, 22, PALETTE.muted, 'center', 'alphabetic');
      context.globalAlpha = 1;
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = 150 + lines.length * PANEL.line + 84;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(7, 8, 15, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 84, 46, accent || PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 150 + i * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 23, PALETTE.gold, 'center');
  }

  function upgradeCardRects() {
    const total = CARD.width * 3 + CARD.gap * 2;
    const x0 = (FIELD.width - total) / 2;
    const rects = [];
    for (let i = 0; i < 3; i += 1) {
      rects.push({ x: x0 + i * (CARD.width + CARD.gap), y: CARD.top, width: CARD.width, height: CARD.height });
    }
    return rects;
  }

  function drawUpgrade(state, hover) {
    context.fillStyle = 'rgba(7, 8, 15, 0.66)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.textBaseline = 'alphabetic';
    text(`WAVE ${state.wave} CLEARED`, FIELD.width / 2, 150, 48, PALETTE.gold, 'center');
    text('Choose a boon — press 1, 2 or 3, or click a card', FIELD.width / 2, 200, 22, PALETTE.muted, 'center');
    text(`Score ${state.score}   •   Wave ${state.wave + 1} next`, FIELD.width / 2, 238, 20, PALETTE.text, 'center');
    const rects = upgradeCardRects();
    for (let i = 0; i < state.upgrades.length; i += 1) {
      const u = state.upgrades[i];
      const r = rects[i];
      const hot = hover === i;
      context.fillStyle = hot ? '#1a2140' : PALETTE.panel;
      context.fillRect(r.x, r.y, r.width, r.height);
      context.strokeStyle = hot ? PALETTE.gold : PALETTE.panelEdge;
      context.lineWidth = hot ? 3 : 2;
      context.strokeRect(r.x, r.y, r.width, r.height);
      text(`[${i + 1}]`, r.x + r.width / 2, r.y + 44, 20, PALETTE.muted, 'center');
      text(u.name, r.x + r.width / 2, r.y + 92, 26, PALETTE.text, 'center');
      text(u.blurb, r.x + r.width / 2, r.y + 138, 19, PALETTE.muted, 'center');
    }
  }

  const TITLE_LINES = [
    'The void is eating the light. Hold it.',
    'Move with W A S D or the arrow keys. Aim with the mouse —',
    'your ship fires on its own. Dash through danger with Space.',
    'Collect the light shards the void drops. Survive 10 waves.',
    '',
  ];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shx = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake : 0;
    const shy = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shx * view.scale, view.y + shy * view.scale);
    drawBackground(state);
    drawShards(state);
    drawEnemies(state);
    drawBullets(state);
    drawParticles(state);
    drawPlayer(state);
    drawPopups(state);
    // Vignette: the arena's edges fall away into the dark.
    if (!vignette.gradient) {
      const g = context.createRadialGradient(FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.35, FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.85);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.5)');
      vignette.gradient = g;
    }
    context.fillStyle = vignette.gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Damage flash: a red wash over the whole field.
    if (state.flash > 0) {
      context.fillStyle = `rgba(255, 40, 70, ${state.flash * 0.28})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }

    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = best > 0 ? `Best score ${best}` : 'Your first run — good luck, keeper.';
      drawPanel('LUMENFALL', TITLE_LINES, 'Press Space or click to begin', PALETTE.gold);
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_UPGRADE) drawUpgrade(state, ui ? ui.hoverCard : -1);
    else if (screen === SCREEN_PAUSED) drawPanel('Paused', ['The void will wait for you.'], 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      drawPanel('THE LIGHT FADES', [`Score ${state.score}`, `Best ${Math.max(best, state.score)}`, `You reached wave ${state.wave}`], 'Press Space or click to try again', PALETTE.danger);
    } else if (screen === SCREEN_VICTORY) {
      drawPanel('LUMENFALL SECURED', [`Score ${state.score}`, `Best ${Math.max(best, state.score)}`, `You held the light through ${WIN_WAVE} waves`], 'Press C to keep playing, or Space to restart', PALETTE.heal);
    }
  }

  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x) / view.scale,
      y: (clientY - rect.top - view.y) / view.scale,
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField, upgradeCardRects };
}
