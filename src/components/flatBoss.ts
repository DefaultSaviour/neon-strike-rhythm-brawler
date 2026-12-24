import type { Enemy } from '../types/game';
import type { BossLook } from '../game/boss';
import { FLOOR_Y } from '../game/layout';
import { drawPicture } from './pictures';

/**
 * What goes on round a boss, for a slow device: the same as in NeonCanvas.tsx, but every part is one picture that is only
 * turned, stretched and faded (see pictures.ts).
 */
type Ctx = CanvasRenderingContext2D;

const rgba = (hex: string, alpha: number) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${alpha})`;

/** A picture drawn round (x, y), turned by `turn`, `sx` and `sy` times as wide and as high */
function put(ctx: Ctx, key: string, x: number, y: number, reach: number, draw: (g: Ctx) => void, { sx = 1, sy, turn = 0, alpha = 1 }: { sx?: number; sy?: number; turn?: number; alpha?: number } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.scale(sx, sy ?? sx);
  ctx.rotate(turn);
  drawPicture(ctx, key, { x: -reach, y: -reach, w: reach * 2, h: reach * 2 }, draw);
  ctx.restore();
}

const disc = (g: Ctx, r: number) => {
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
};

export function flatPortal(ctx: Ctx, x: number, u: number, look: BossLook, time: number) {
  const open = 1 - Math.pow(1 - u, 2);
  const cy = FLOOR_Y - 125;
  const ry = 135 * open;
  const rx = 22 + 34 * open;
  const ring = (g: Ctx) => {
    g.strokeStyle = rgba(look.color, 0.8);
    g.shadowColor = look.color;
    g.shadowBlur = 16;
    g.lineWidth = 2.5;
    disc(g, 60);
    g.stroke();
  };
  put(ctx, `portalRing,${look.color}`, x, FLOOR_Y + 2, 76, ring, { sx: (30 + 50 * open) / 60, sy: (9 + 6 * open) / 60 });
  put(
    ctx,
    `rift,${look.color}`,
    x,
    cy,
    76,
    (g) => {
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, 60);
      fill.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
      fill.addColorStop(0.7, 'rgba(20, 0, 30, 0.85)');
      fill.addColorStop(1, rgba(look.color, 0.25));
      g.fillStyle = fill;
      disc(g, 60);
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = g.shadowColor = look.color;
      g.shadowBlur = 24;
      g.stroke();
    },
    { sx: rx / 60, sy: ry / 60 }
  );
  put(
    ctx,
    `swirl,${look.accent}`,
    x,
    cy,
    76,
    (g) => {
      g.strokeStyle = g.shadowColor = look.accent;
      g.shadowBlur = 8;
      g.lineWidth = 1.6;
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const r = 60 * (1.2 - 0.03 * i);
        g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        g.lineTo(Math.cos(a + 0.35) * (r - 12), Math.sin(a + 0.35) * (r - 12));
      }
      g.stroke();
    },
    { sx: rx / 60, sy: ry / 60, turn: time * 5, alpha: 0.8 }
  );
}

export function flatWindup(ctx: Ctx, x: number, y: number, charge: number, look: BossLook, time: number, radius: number) {
  const r = radius * Math.pow(charge, 0.7);
  const reach = r + 30 * (1 - charge);
  const alpha = 0.35 + 0.65 * charge;
  put(
    ctx,
    `gather,${look.accent}`,
    x,
    y,
    54,
    (g) => {
      g.lineCap = 'round';
      g.strokeStyle = g.shadowColor = look.accent;
      g.shadowBlur = 12;
      g.lineWidth = 2.4;
      g.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        g.moveTo(Math.cos(a) * 27, Math.sin(a) * 27);
        g.lineTo(Math.cos(a) * 40, Math.sin(a) * 40);
      }
      g.stroke();
    },
    { sx: (reach + 13) / 40, turn: time * 4, alpha }
  );
  put(
    ctx,
    `halo,${look.accent},${look.color}`,
    x,
    y,
    30,
    (g) => {
      const halo = g.createRadialGradient(0, 0, 0, 0, 0, 30);
      halo.addColorStop(0, rgba(look.accent, 0.55));
      halo.addColorStop(1, rgba(look.color, 0));
      g.fillStyle = halo;
      g.fillRect(-30, -30, 60, 60);
    },
    { alpha: alpha * charge }
  );
  if (r > 0.5) {
    const ball = (g: Ctx) => {
      g.fillStyle = look.color;
      g.shadowColor = look.accent;
      g.shadowBlur = 16;
      disc(g, 12);
      g.fill();
    };
    put(ctx, `gathered,${look.color}`, x, y, 28, ball, { sx: r / 12, alpha });
  }
}

export function flatRoar(ctx: Ctx, x: number, y: number, u: number, look: BossLook) {
  for (const lag of [0, 0.25]) {
    const k = u - lag;
    if (k <= 0) continue;
    const ring = (g: Ctx) => {
      g.strokeStyle = '#ffffff';
      g.shadowColor = look.color;
      g.shadowBlur = 20;
      g.lineWidth = 3;
      disc(g, 100);
      g.stroke();
    };
    put(ctx, `roar,${look.color}`, x, y, 122, ring, { sx: (40 + 150 * k) / 100, sy: (30 + 110 * k) / 100, alpha: (1 - k) * 0.9 });
  }
}

export function flatWisp(ctx: Ctx, enemy: Enemy, y: number, r: number, look: BossLook, time: number, amount: number) {
  const away = enemy.lane === 'left' ? -1 : 1;
  const flicker = 0.75 + 0.25 * Math.sin(time * 23 + enemy.targetTime * 5);
  for (let k = 0; k < 3; k++) {
    const smoke = (g: Ctx) => {
      g.fillStyle = 'rgba(12, 0, 22, 0.9)';
      g.strokeStyle = g.shadowColor = look.color;
      g.lineWidth = 1.2;
      g.shadowBlur = 6;
      disc(g, 12);
      g.fill();
      if (k === 0) g.stroke();
    };
    put(ctx, `wisp,${look.color},${k === 0}`, enemy.x + away * k * r * 0.9, y + Math.sin(time * 9 + k) * 2, 20, smoke, { sx: (r * (1 - k * 0.25)) / 12, alpha: 0.22 * amount * flicker });
  }
}

/** How many ways a bolt crackles */
const BOLTS = 8;

export function flatBoltTrail(ctx: Ctx, enemy: Enemy, songTime: number, y: number, look: BossLook) {
  const way = Math.abs(Math.floor(songTime * 30) + Math.floor(enemy.targetTime * 7)) % BOLTS;
  const bolt = (g: Ctx) => {
    g.lineCap = g.lineJoin = 'round';
    for (const [width, color, blur] of [
      [6, look.color, 18],
      [2, '#ffffff', 6],
    ] as const) {
      g.strokeStyle = color;
      g.shadowColor = look.color;
      g.shadowBlur = blur;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(0, 0);
      for (let k = 1; k <= 5; k++) {
        const jitter = Math.sin(way * 1.7 + k * 2.3) * 9;
        g.lineTo(k * 13, k % 2 ? jitter : -jitter * 0.6);
      }
      g.stroke();
    }
  };
  ctx.save();
  ctx.translate(enemy.x, y);
  ctx.scale(enemy.lane === 'left' ? -1 : 1, 1);
  drawPicture(ctx, `bolt,${look.color},${way}`, { x: -16, y: -26, w: 98, h: 52 }, bolt);
  ctx.restore();
}

export function flatLobTarget(ctx: Ctx, lane: 'left' | 'right', hitLineOffset: number, songTime: number, u: number, look: BossLook) {
  const x = (lane === 'left' ? -1 : 1) * hitLineOffset;
  const r = 30 - 12 * u;
  const alpha = 0.45 + 0.55 * u;
  const dashes = (g: Ctx) => {
    g.strokeStyle = look.accent;
    g.shadowColor = look.color;
    g.shadowBlur = 14;
    g.lineWidth = 2.4;
    g.setLineDash([7, 6]);
    disc(g, 24);
    g.stroke();
  };
  put(ctx, `target,${look.accent}`, x, -6, 40, dashes, { sx: r / 24, turn: (songTime * 40) / 24, alpha });
  const arrow = (g: Ctx) => {
    g.fillStyle = look.accent;
    g.shadowColor = look.color;
    g.shadowBlur = 10;
    g.beginPath();
    g.moveTo(-8, -10);
    g.lineTo(8, -10);
    g.lineTo(0, 0);
    g.closePath();
    g.fill();
  };
  put(ctx, `arrow,${look.accent}`, x, -6 - r - 10 - 6 * Math.sin(songTime * 10), 22, arrow, { alpha });
}

/** A fist knocked back at the boss, and its tail toward (backX, backY) */
export function flatReturning(ctx: Ctx, x: number, y: number, backX: number, backY: number, r: number, hot: string, look: BossLook) {
  const dx = (backX - x) * 2.5;
  const dy = (backY - y) * 2.5;
  const long = Math.hypot(dx, dy);
  if (long > 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.scale(long / 40, r / 10);
    drawPicture(ctx, `comet,${look.accent}`, { x: 0, y: -7, w: 40, h: 14 }, (g) => {
      const tail = g.createLinearGradient(0, 0, 40, 0);
      tail.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
      tail.addColorStop(1, rgba(look.accent, 0));
      g.fillStyle = tail;
      g.fillRect(0, -6.5, 40, 13);
    });
    ctx.restore();
  }
  const ball = (g: Ctx) => {
    g.fillStyle = hot;
    g.shadowColor = look.accent;
    g.shadowBlur = 26;
    disc(g, 11);
    g.fill();
    g.fillStyle = '#ffffff';
    g.shadowBlur = 0;
    disc(g, 6);
    g.fill();
  };
  put(ctx, `returned,${look.accent}`, x, y, 38, ball, { sx: r / 11 });
}

/** Everything one kind of boss can show, once each, on a canvas nobody sees */
export function flatBossTasks(ctx: Ctx, look: BossLook, hitLineOffset: number): (() => void)[] {
  const fist = { lane: 'left', x: 0, targetTime: 0 } as Enemy;
  return [
    () => flatPortal(ctx, 0, 1, look, 0),
    () => flatWindup(ctx, 0, 0, 0.5, look, 0, 9),
    () => flatRoar(ctx, 0, 0, 0.5, look),
    () => flatWisp(ctx, fist, 0, 9, look, 0, 1),
    () => flatLobTarget(ctx, 'left', hitLineOffset, 0, 0, look),
    () => flatReturning(ctx, 0, 0, 9, 9, 9, look.accent, look),
    ...Array.from({ length: BOLTS }, (_, i) => () => flatBoltTrail(ctx, fist, (i + 0.5) / 30, 0, look)),
  ];
}
