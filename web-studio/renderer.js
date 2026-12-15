import { getHidAction, SKINS } from './skins.js';

export const LOGICAL_SIZE = 466;
export const CX = 233;
export const CY = 233;

const BASE_SECTORS = [
  { start: 270, end: 390, mid: 330 }, // 0: 右上 (Copy)
  { start: 150, end: 270, mid: 210 }, // 1: 左上 (Delete)
  { start: 30, end: 150, mid: 90 },   // 2: 下方 (Paste)
];

function deg2rad(deg) {
  return (deg * Math.PI) / 180;
}

function normAngle360(deg) {
  return ((deg % 360) + 360) % 360;
}

function hexToRgba(hex, alpha = 1) {
  if (!hex || typeof hex !== 'string') return `rgba(255,255,255,${alpha})`;
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(255,255,255,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function hitTestSector(x, y, config) {
  const dx = x - CX;
  const dy = y - CY;
  const r = Math.hypot(dx, dy);
  const mode = config?.layoutMode || 'pie';
  const outer =
    mode === 'pie' || mode === 'themed_pie'
      ? (config?.geometry?.outerRadius ?? (mode === 'themed_pie' ? 233 : 165))
      : 214;
  const inner = config?.geometry?.innerRadius ?? 0;
  if (r > outer || r < inner) return -1;

  const rot = config?.geometry?.rotationDeg ?? 0;
  const rawScreenDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const ang = normAngle360(rawScreenDeg - rot);

  if (ang >= 270 || ang < 30) return 0;
  if (ang >= 150 && ang < 270) return 1;
  return 2;
}

export function hitTestThemePicker(x, y) {
  if (x >= 14 && x <= 132 && y >= 100 && y <= 244) return 'prev';
  if (x >= 334 && x <= 452 && y >= 100 && y <= 244) return 'next';
  if (x >= 46 && x <= 280 && y >= 290 && y <= 356) return 'brightness_slider';
  if (x >= 282 && x <= 424 && y >= 290 && y <= 356) return 'power_led';
  if (x >= 72 && x <= 228 && y >= 356 && y <= 440) return 'cancel';
  if (x >= 232 && x <= 394 && y >= 356 && y <= 440) return 'save';
  return null;
}

export function brightnessFromSliderX(x) {
  const ratio = Math.max(0, Math.min(1, (x - 84) / (254 - 84)));
  return Math.round(30 + ratio * 225);
}

function drawVectorIcon(ctx, icon, cx, cy, size, color, pixelMode = false) {
  if (!icon || icon === 'none') return;
  ctx.save();
  ctx.translate(cx, cy);

  if (pixelMode) {
    drawPixelIcon(ctx, icon, size, color);
    ctx.restore();
    return;
  }

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const s = size * 0.48;

  if (icon === 'copy') {
    ctx.strokeRect(-s * 0.72, -s * 0.78, s * 1.0, s * 1.15);
    ctx.beginPath();
    ctx.roundRect(-s * 0.18, -s * 0.25, s * 1.0, s * 1.15, 2.5);
    ctx.stroke();
  } else if (icon === 'delete') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.95, 0);
    ctx.lineTo(-s * 0.35, -s * 0.68);
    ctx.lineTo(s * 0.9, -s * 0.68);
    ctx.lineTo(s * 0.9, s * 0.68);
    ctx.lineTo(-s * 0.35, s * 0.68);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-s * 0.05, -s * 0.28);
    ctx.lineTo(s * 0.45, s * 0.28);
    ctx.moveTo(s * 0.45, -s * 0.28);
    ctx.lineTo(-s * 0.05, s * 0.28);
    ctx.stroke();
  } else if (icon === 'paste') {
    ctx.beginPath();
    ctx.roundRect(-s * 0.7, -s * 0.62, s * 1.4, s * 1.45, 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-s * 0.32, -s * 0.88, s * 0.64, s * 0.38, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 0.35, -s * 0.05);
    ctx.lineTo(s * 0.35, -s * 0.05);
    ctx.moveTo(-s * 0.35, s * 0.35);
    ctx.lineTo(s * 0.22, s * 0.35);
    ctx.stroke();
  } else if (icon === 'undo') {
    ctx.beginPath();
    ctx.arc(s * 0.1, s * 0.12, s * 0.65, deg2rad(205), deg2rad(40), false);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, -s * 0.15);
    ctx.lineTo(-s * 0.85, -s * 0.55);
    ctx.lineTo(-s * 0.22, -s * 0.55);
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'cut') {
    ctx.beginPath();
    ctx.arc(-s * 0.45, s * 0.5, s * 0.26, 0, Math.PI * 2);
    ctx.arc(s * 0.45, s * 0.5, s * 0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, s * 0.28);
    ctx.lineTo(s * 0.48, -s * 0.75);
    ctx.moveTo(s * 0.3, s * 0.28);
    ctx.lineTo(-s * 0.48, -s * 0.75);
    ctx.stroke();
  } else if (icon === 'check') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.75, s * 0.05);
    ctx.lineTo(-s * 0.2, s * 0.62);
    ctx.lineTo(s * 0.8, -s * 0.58);
    ctx.stroke();
  }

  ctx.restore();
}

function drawPixelIcon(ctx, icon, size, color) {
  ctx.fillStyle = color;
  const u = Math.max(2, Math.round(size / 9));
  const rect = (gx, gy, w = 1, h = 1) => {
    ctx.fillRect(Math.round(gx * u), Math.round(gy * u), Math.round(w * u), Math.round(h * u));
  };
  if (icon === 'copy') {
    rect(-4, -4, 5, 1); rect(-4, -3, 1, 5); rect(-4, 1, 2, 1);
    rect(-1, -1, 5, 1); rect(-1, 0, 1, 4); rect(3, 0, 1, 4); rect(-1, 4, 5, 1);
  } else if (icon === 'delete') {
    rect(-2, -3, 6, 1); rect(-2, 2, 6, 1); rect(3, -2, 1, 4);
    rect(-3, -2, 1, 1); rect(-4, -1, 1, 2); rect(-3, 1, 1, 1);
    rect(0, -1, 1, 1); rect(1, 0, 1, 1); rect(0, 1, 1, 1); rect(2, -1, 1, 1); rect(2, 1, 1, 1);
  } else if (icon === 'paste') {
    rect(-1, -4, 3, 1); rect(-3, -3, 7, 1); rect(-3, -2, 1, 6); rect(3, -2, 1, 6);
    rect(-3, 4, 7, 1); rect(-1, 0, 3, 1); rect(-1, 2, 2, 1);
  } else {
    rect(-2, -2, 4, 4);
  }
}

// ======================== 无缝主题场景绘制 ========================

function drawSoftCloud(ctx, x, y, scale, color = 'rgba(255,255,255,0.75)') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(-20, 4, 15, 0, Math.PI * 2);
  ctx.arc(0, -4, 21, 0, Math.PI * 2);
  ctx.arc(22, 3, 16, 0, Math.PI * 2);
  ctx.arc(4, 10, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSparkle(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.2, -r * 0.2, r, 0);
  ctx.quadraticCurveTo(r * 0.2, r * 0.2, 0, r);
  ctx.quadraticCurveTo(-r * 0.2, r * 0.2, -r, 0);
  ctx.quadraticCurveTo(-r * 0.2, -r * 0.2, 0, -r);
  ctx.fill();
  ctx.restore();
}

function drawGrassTuft(ctx, x, y, scale, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  for (const [ang, h] of [[-0.45, 16], [-0.12, 21], [0.22, 18], [0.5, 13]]) {
    ctx.save();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.quadraticCurveTo(0, -h * 0.6, 3, -h);
    ctx.quadraticCurveTo(3, -h * 0.4, 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawFlowerCloud(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const px = Math.cos(a) * r * 0.52;
    const py = Math.sin(a) * r * 0.52;
    ctx.moveTo(px + r * 0.48, py);
    ctx.arc(px, py, r * 0.48, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGlossyBubble(ctx, x, y, r) {
  ctx.save();
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  grad.addColorStop(0, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.6, 'rgba(186,230,253,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0.55)');
  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.35, r * 0.22, r * 0.11, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawOzEmeraldScene(ctx) {
  // Sunlit emerald-mint sky
  const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_SIZE);
  sky.addColorStop(0, '#0D3B2E');
  sky.addColorStop(0.38, '#16654A');
  sky.addColorStop(0.7, '#1B4332');
  sky.addColorStop(1, '#081C15');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Warm emerald-gold sun glow behind Emerald City
  const sunGlow = ctx.createRadialGradient(CX, 145, 8, CX, 145, 165);
  sunGlow.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
  sunGlow.addColorStop(0.45, 'rgba(52, 211, 153, 0.28)');
  sunGlow.addColorStop(1, 'rgba(13, 59, 46, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  drawSoftCloud(ctx, 118, 92, 0.9, 'rgba(209, 250, 229, 0.28)');
  drawSoftCloud(ctx, 348, 86, 0.85, 'rgba(254, 249, 195, 0.25)');

  // Distant Emerald City crystal spires
  ctx.save();
  ctx.fillStyle = 'rgba(16, 185, 129, 0.42)';
  const towers = [
    [194, 150, 12, 42],
    [208, 132, 14, 60],
    [224, 114, 18, 78],
    [244, 130, 14, 62],
    [260, 148, 12, 44],
  ];
  for (const [tx, ty, tw, th] of towers) {
    ctx.fillRect(tx, ty, tw, th);
    ctx.beginPath();
    ctx.moveTo(tx - 2, ty);
    ctx.lineTo(tx + tw / 2, ty - 18);
    ctx.lineTo(tx + tw + 2, ty);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Layered rolling emerald hills
  ctx.fillStyle = '#15803D';
  ctx.beginPath();
  ctx.moveTo(0, 250);
  ctx.quadraticCurveTo(120, 190, 240, 232);
  ctx.quadraticCurveTo(360, 270, 466, 218);
  ctx.lineTo(466, 466);
  ctx.lineTo(0, 466);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#166534';
  ctx.beginPath();
  ctx.moveTo(0, 285);
  ctx.quadraticCurveTo(150, 240, 290, 278);
  ctx.quadraticCurveTo(390, 305, 466, 268);
  ctx.lineTo(466, 466);
  ctx.lineTo(0, 466);
  ctx.closePath();
  ctx.fill();

  // Winding Yellow Brick Road
  const roadGrad = ctx.createLinearGradient(CX, 210, CX, 450);
  roadGrad.addColorStop(0, '#FDE047');
  roadGrad.addColorStop(0.5, '#F59E0B');
  roadGrad.addColorStop(1, '#B45309');
  ctx.fillStyle = roadGrad;
  ctx.beginPath();
  ctx.moveTo(226, 212);
  ctx.bezierCurveTo(205, 275, 285, 325, 295, 466);
  ctx.lineTo(175, 466);
  ctx.bezierCurveTo(220, 340, 185, 275, 238, 212);
  ctx.closePath();
  ctx.fill();

  // Subtle brick lines on the yellow road
  ctx.strokeStyle = 'rgba(146, 64, 14, 0.35)';
  ctx.lineWidth = 1.5;
  for (const [ry, rw] of [[280, 22], [312, 30], [346, 38], [382, 46]]) {
    ctx.beginPath();
    ctx.moveTo(CX - rw * 0.5, ry);
    ctx.lineTo(CX + rw * 0.5, ry);
    ctx.stroke();
  }

  // Foreground deep emerald meadow & wildflowers
  ctx.fillStyle = '#064E3B';
  ctx.beginPath();
  ctx.moveTo(0, 370);
  ctx.quadraticCurveTo(130, 335, 233, 365);
  ctx.quadraticCurveTo(340, 395, 466, 355);
  ctx.lineTo(466, 466);
  ctx.lineTo(0, 466);
  ctx.closePath();
  ctx.fill();

  for (const [gx, gy, sc] of [[90, 358, 1.0], [135, 382, 0.85], [338, 376, 0.95], [380, 354, 1.05]]) {
    drawGrassTuft(ctx, gx, gy, sc, '#22C55E');
  }

  // Tiny wildflowers & fairy sparkles
  for (const [fx, fy, col] of [[112, 345, '#FDE047'], [152, 395, '#F9A8D4'], [320, 390, '#FFFFFF'], [358, 345, '#FDE047']]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [sx, sy, sr] of [[156, 118, 6], [312, 126, 5], [233, 78, 7], [92, 235, 5], [374, 224, 5]]) {
    drawSparkle(ctx, sx, sy, sr, 'rgba(254, 240, 138, 0.85)');
  }
}

function drawFreshMeadowScene(ctx) {
  // Bright spring sky
  const sky = ctx.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, '#0EA5E9');
  sky.addColorStop(0.55, '#38BDF8');
  sky.addColorStop(1, '#BAE6FD');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Warm sunbeams
  const sun = ctx.createRadialGradient(350, 88, 6, 350, 88, 120);
  sun.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
  sun.addColorStop(0.3, 'rgba(253, 224, 71, 0.45)');
  sun.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  drawSoftCloud(ctx, 112, 92, 1.0, 'rgba(255, 255, 255, 0.88)');
  drawSoftCloud(ctx, 295, 115, 0.85, 'rgba(255, 255, 255, 0.78)');

  // Rolling sunlit grass hills
  ctx.fillStyle = '#4ADE80';
  ctx.beginPath();
  ctx.moveTo(0, 260);
  ctx.quadraticCurveTo(140, 210, 265, 248);
  ctx.quadraticCurveTo(370, 280, 466, 238);
  ctx.lineTo(466, 466);
  ctx.lineTo(0, 466);
  ctx.closePath();
  ctx.fill();

  const hillGrad = ctx.createLinearGradient(0, 250, 0, 466);
  hillGrad.addColorStop(0, '#22C55E');
  hillGrad.addColorStop(0.6, '#15803D');
  hillGrad.addColorStop(1, '#064E3B');
  ctx.fillStyle = hillGrad;
  ctx.beginPath();
  ctx.moveTo(0, 300);
  ctx.quadraticCurveTo(160, 265, 290, 305);
  ctx.quadraticCurveTo(380, 330, 466, 290);
  ctx.lineTo(466, 466);
  ctx.lineTo(0, 466);
  ctx.closePath();
  ctx.fill();

  // Foreground blades of grass
  for (let gx = 40; gx <= 426; gx += 26) {
    drawGrassTuft(ctx, gx, 396 + Math.sin(gx) * 14, 0.9, '#4ADE80');
  }

  // Daisies & floating dandelion seeds
  for (const [dx, dy] of [[115, 360], [178, 392], [302, 384], [362, 355]]) {
    ctx.fillStyle = '#FFFFFF';
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(dx + Math.cos(a) * 4, dy + Math.sin(a) * 4, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(dx, dy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [sx, sy] of [[170, 145], [248, 108], [330, 175]]) {
    drawSparkle(ctx, sx, sy, 4, 'rgba(255,255,255,0.75)');
  }
}

function drawUnderseaBubbleScene(ctx) {
  // Tropical ocean aqua gradient
  const sea = ctx.createLinearGradient(0, 0, 0, LOGICAL_SIZE);
  sea.addColorStop(0, '#06B6D4');
  sea.addColorStop(0.55, '#0891B2');
  sea.addColorStop(1, '#0E7490');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Underwater sunrays from surface
  ctx.save();
  for (const [rx, rw] of [[120, 48], [220, 74], [320, 44]]) {
    const ray = ctx.createLinearGradient(rx, 0, rx - 30, 320);
    ray.addColorStop(0, 'rgba(207, 250, 254, 0.34)');
    ray.addColorStop(1, 'rgba(6, 182, 212, 0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(rx - rw * 0.4, 0);
    ctx.lineTo(rx + rw * 0.4, 0);
    ctx.lineTo(rx + rw * 0.9 - 25, 320);
    ctx.lineTo(rx - rw * 0.6 - 25, 320);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Iconic whimsical flower-shaped underwater clouds (original cartoon motif)
  drawFlowerCloud(ctx, 106, 86, 26, 'rgba(244, 114, 182, 0.38)');
  drawFlowerCloud(ctx, 355, 92, 24, 'rgba(192, 132, 252, 0.38)');
  drawFlowerCloud(ctx, 232, 62, 18, 'rgba(165, 243, 252, 0.34)');

  // Golden sandy ocean floor
  const sand = ctx.createLinearGradient(0, 345, 0, 466);
  sand.addColorStop(0, '#FDE68A');
  sand.addColorStop(0.5, '#FBBF24');
  sand.addColorStop(1, '#D97706');
  ctx.fillStyle = sand;
  ctx.beginPath();
  ctx.moveTo(0, 372);
  ctx.quadraticCurveTo(118, 342, 233, 366);
  ctx.quadraticCurveTo(348, 390, 466, 354);
  ctx.lineTo(466, 466);
  ctx.lineTo(0, 466);
  ctx.closePath();
  ctx.fill();

  // Geometric tropical pineapple silhouette on distant seabed (non-infringing element)
  ctx.save();
  ctx.translate(82, 345);
  ctx.fillStyle = '#15803D';
  for (const ang of [-0.5, -0.15, 0.2, 0.55]) {
    ctx.save();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, -34, 5, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(146, 64, 14, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-14, -10); ctx.lineTo(14, 10);
  ctx.moveTo(-14, 10); ctx.lineTo(14, -10);
  ctx.stroke();
  ctx.restore();

  // Swaying green kelp fronds
  ctx.save();
  ctx.strokeStyle = '#10B981';
  ctx.lineCap = 'round';
  for (const [kx, kh, kw] of [[372, 95, 9], [392, 74, 7], [52, 82, 8]]) {
    ctx.lineWidth = kw;
    ctx.beginPath();
    ctx.moveTo(kx, 395);
    ctx.bezierCurveTo(kx - 14, 395 - kh * 0.35, kx + 14, 395 - kh * 0.7, kx - 4, 395 - kh);
    ctx.stroke();
  }
  ctx.restore();

  // Glossy floating ocean bubbles
  for (const [bx, by, br] of [
    [152, 164, 11],
    [172, 134, 7],
    [320, 178, 13],
    [340, 146, 7],
    [296, 266, 9],
    [164, 286, 8],
    [233, 180, 6],
  ]) {
    drawGlossyBubble(ctx, bx, by, br);
  }
}

function drawSakuraScene(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_SIZE);
  sky.addColorStop(0, '#1E1035');
  sky.addColorStop(0.55, '#4A1D5E');
  sky.addColorStop(1, '#1A0E2E');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Glowing full moon
  const moonGlow = ctx.createRadialGradient(325, 115, 14, 325, 115, 96);
  moonGlow.addColorStop(0, 'rgba(255, 241, 242, 0.95)');
  moonGlow.addColorStop(0.4, 'rgba(244, 114, 182, 0.32)');
  moonGlow.addColorStop(1, 'rgba(74, 29, 94, 0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  ctx.fillStyle = '#FFF1F2';
  ctx.beginPath();
  ctx.arc(325, 115, 26, 0, Math.PI * 2);
  ctx.fill();

  // Misty twilight mountains
  ctx.fillStyle = '#3B185F';
  ctx.beginPath();
  ctx.moveTo(0, 310);
  ctx.lineTo(130, 240);
  ctx.lineTo(255, 295);
  ctx.lineTo(370, 232);
  ctx.lineTo(466, 290);
  ctx.lineTo(466, 466);
  ctx.lineTo(0, 466);
  ctx.closePath();
  ctx.fill();

  // Cherry blossom branch from upper-left
  ctx.strokeStyle = '#2B0E3B';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(15, 150);
  ctx.quadraticCurveTo(105, 128, 178, 86);
  ctx.stroke();

  // Drifting sakura petals
  ctx.fillStyle = 'rgba(251, 207, 232, 0.78)';
  for (const [px, py, ang] of [
    [118, 108, 0.4], [156, 86, -0.3], [218, 144, 0.7],
    [295, 178, -0.5], [148, 255, 0.2], [355, 245, 0.8], [233, 355, -0.4],
  ]) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawSunsetOceanScene(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, 290);
  sky.addColorStop(0, '#1E1B4B');
  sky.addColorStop(0.45, '#BE185D');
  sky.addColorStop(0.78, '#F97316');
  sky.addColorStop(1, '#FDE047');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Radiant sun
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.arc(CX, 226, 48, 0, Math.PI * 2);
  ctx.fill();

  // Layered waves
  for (const [wy, amp, col] of [
    [270, 14, '#1D4ED8'],
    [315, 16, '#1E40AF'],
    [362, 12, '#172554'],
    [404, 10, '#090D24'],
  ]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, wy);
    for (let x = 0; x <= LOGICAL_SIZE; x += 40) {
      ctx.lineTo(x, wy + Math.sin(x * 0.03 + wy) * amp);
    }
    ctx.lineTo(466, 466);
    ctx.lineTo(0, 466);
    ctx.closePath();
    ctx.fill();
  }

  // Shimmering sun reflection streaks
  ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
  for (const [ry, rw] of [[282, 76], [298, 56], [316, 42], [334, 28]]) {
    ctx.fillRect(CX - rw / 2, ry, rw, 3);
  }
}

function drawStarryCampScene(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_SIZE);
  sky.addColorStop(0, '#02040A');
  sky.addColorStop(0.7, '#0B132B');
  sky.addColorStop(1, '#090D16');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Twinkling stars
  const stars = [
    [96, 95, 2], [148, 65, 1.5], [202, 104, 1.8], [282, 72, 2.2], [362, 112, 1.6],
    [118, 165, 1.4], [344, 178, 2], [74, 215, 1.5], [392, 232, 1.7], [233, 142, 1.8],
  ];
  for (const [sx, sy, sr] of stars) {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  drawSparkle(ctx, 162, 128, 6, '#FEF08A');
  drawSparkle(ctx, 315, 148, 5, '#BAE6FD');

  // Crescent moon
  ctx.save();
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(318, 92, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#050814';
  ctx.beginPath();
  ctx.arc(326, 86, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Pine silhouette along lower horizon
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 365, LOGICAL_SIZE, 110);
  for (const [px, py, ph] of [[86, 372, 56], [122, 376, 44], [344, 376, 46], [380, 370, 58]]) {
    ctx.beginPath();
    ctx.moveTo(px, py - ph);
    ctx.lineTo(px - ph * 0.34, py);
    ctx.lineTo(px + ph * 0.34, py);
    ctx.closePath();
    ctx.fill();
  }

  // Warm campfire glow near bottom center
  const fire = ctx.createRadialGradient(CX, 396, 4, CX, 396, 62);
  fire.addColorStop(0, 'rgba(251, 146, 60, 0.65)');
  fire.addColorStop(0.5, 'rgba(249, 115, 22, 0.18)');
  fire.addColorStop(1, 'rgba(9, 13, 22, 0)');
  ctx.fillStyle = fire;
  ctx.fillRect(0, 330, LOGICAL_SIZE, 136);
}

function drawMinimalSeamlessScene(ctx, config) {
  ctx.fillStyle = config.colors.bg || '#05070B';
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
  // Soft ambient halo under each pad (no seams or borders)
  const rot = config.geometry.rotationDeg || 0;
  for (let i = 0; i < 3; i++) {
    const midRad = deg2rad(BASE_SECTORS[i].mid + rot);
    const px = CX + Math.cos(midRad) * 116;
    const py = CY + Math.sin(midRad) * 116;
    const glow = ctx.createRadialGradient(px, py, 4, px, py, 96);
    glow.addColorStop(0, hexToRgba(config.sectors[i].color, 0.24));
    glow.addColorStop(1, 'rgba(5,7,11,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
  }
}

function drawScenicBackground(ctx, config) {
  switch (config.scenicTheme) {
    case 'oz_emerald':
      drawOzEmeraldScene(ctx);
      break;
    case 'fresh_meadow':
      drawFreshMeadowScene(ctx);
      break;
    case 'undersea_bubble':
      drawUnderseaBubbleScene(ctx);
      break;
    case 'sakura_garden':
      drawSakuraScene(ctx);
      break;
    case 'sunset_ocean':
      drawSunsetOceanScene(ctx);
      break;
    case 'starry_camp':
      drawStarryCampScene(ctx);
      break;
    case 'minimal':
    default:
      drawMinimalSeamlessScene(ctx, config);
      break;
  }
}

function drawDialTicks(ctx, config) {
  if (!config.geometry.showTicks) return;
  const isThemedPie = config.layoutMode === 'themed_pie';
  const baseOuter = config.geometry.outerRadius || (isThemedPie ? 186 : 205);
  const rOut = isThemedPie ? Math.min(222, baseOuter + 12) : Math.min(220, baseOuter);
  ctx.save();
  for (let i = 0; i < 60; i++) {
    const deg = normAngle360(i * 6 - 90);
    // Keep top BLE pill and bottom battery/balance pill completely clear in themed_pie
    if (isThemedPie && ((deg >= 250 && deg <= 290) || (deg >= 62 && deg <= 118))) continue;
    const a = deg2rad(deg);
    const isMajor = i % 5 === 0;
    const len = isMajor ? 7 : 3.5;
    ctx.strokeStyle = hexToRgba(config.colors.ring, isMajor ? 0.65 : 0.25);
    ctx.lineWidth = isMajor ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(CX + Math.cos(a) * (rOut - len), CY + Math.sin(a) * (rOut - len));
    ctx.lineTo(CX + Math.cos(a) * rOut, CY + Math.sin(a) * rOut);
    ctx.stroke();
  }
  ctx.restore();
}

// ======================== 无缝悬浮按键绘制 ========================

function drawSeamlessActionPads(ctx, config, simState) {
  const { colors, sectors, geometry, scenicTheme } = config;
  const rot = geometry.rotationDeg || 0;
  const padR = geometry.padRadius || 48;
  const dist = 114;

  for (let i = 0; i < 3; i++) {
    const sec = sectors[i];
    const midRad = deg2rad(BASE_SECTORS[i].mid + rot);
    const px = CX + Math.cos(midRad) * dist;
    const py = CY + Math.sin(midRad) * dist;

    const isHighlighted = simState.highlightSector === i;
    const isHovered = simState.hoverSector === i && !isHighlighted;
    const isLongDeleting = isHighlighted && simState.blueLongPress && sec.longPressRepeat;

    ctx.save();

    // Soft ambient bloom on hover or press
    if (isHighlighted || isHovered) {
      const bloom = ctx.createRadialGradient(px, py, padR * 0.4, px, py, padR + 28);
      bloom.addColorStop(0, hexToRgba(isHighlighted ? colors.flash : sec.accentColor, 0.55));
      bloom.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(px, py, padR + 28, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;

    ctx.beginPath();
    ctx.arc(px, py, padR, 0, Math.PI * 2);

    if (isHighlighted) {
      ctx.fillStyle = colors.flash || '#FFFFFF';
    } else {
      const grad = ctx.createRadialGradient(px - padR * 0.3, py - padR * 0.35, 4, px, py, padR);
      grad.addColorStop(0, hexToRgba(sec.accentColor || sec.color, 0.92));
      grad.addColorStop(1, hexToRgba(sec.color, 0.86));
      ctx.fillStyle = grad;
    }
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Undersea sponge dimple texture on Copy pad (non-infringing texture accent)
    if (scenicTheme === 'undersea_bubble' && i === 0 && !isHighlighted) {
      ctx.fillStyle = 'rgba(180, 83, 9, 0.22)';
      for (const [dx, dy, dr] of [[-24, -18, 4.5], [22, -22, 3.5], [26, 16, 4.5], [-22, 22, 3]]) {
        ctx.beginPath();
        ctx.arc(px + dx, py + dy, dr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Glossy specular crescent for bubble / glass aesthetic
    if (!isHighlighted) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.ellipse(px - padR * 0.24, py - padR * 0.48, padR * 0.42, padR * 0.16, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Smooth rim
    ctx.strokeStyle = isHighlighted ? '#FFFFFF' : hexToRgba(sec.accentColor || '#FFFFFF', 0.72);
    ctx.lineWidth = isHovered ? 2.5 : 1.6;
    ctx.beginPath();
    ctx.arc(px, py, padR, 0, Math.PI * 2);
    ctx.stroke();

    // Icon + Text
    const fg = isHighlighted ? '#0F172A' : sec.textColor || '#FFFFFF';
    const mode = sec.labelMode || 'icon+text';
    if (mode !== 'none') {
      const showIcon = (mode === 'icon+text' || mode === 'icon') && sec.icon && sec.icon !== 'none';
      const showText = mode === 'icon+text' || mode === 'text';

      if (showIcon && showText) {
        drawVectorIcon(ctx, sec.icon, px, py - 12, 22, fg, false);
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 12px "Inter", "PingFang SC", sans-serif';
        ctx.fillText(sec.label || '', px, py + 10);
        if (sec.sublabel) {
          ctx.fillStyle = isHighlighted ? 'rgba(15,23,42,0.75)' : hexToRgba(fg, 0.78);
          ctx.font = '600 9.5px "JetBrains Mono", sans-serif';
          ctx.fillText(sec.sublabel, px, py + 23);
        }
      } else if (showIcon) {
        drawVectorIcon(ctx, sec.icon, px, py, 28, fg, false);
      } else if (showText) {
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 13px "Inter", "PingFang SC", sans-serif';
        ctx.fillText(sec.label || '', px, sec.sublabel ? py - 5 : py);
        if (sec.sublabel) {
          ctx.fillStyle = hexToRgba(fg, 0.78);
          ctx.font = '600 10px "JetBrains Mono", sans-serif';
          ctx.fillText(sec.sublabel, px, py + 11);
        }
      }

      if (isLongDeleting && simState.deleteRepeatCount > 1) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`×${simState.deleteRepeatCount}`, px, py - 30);
      }
    }

    ctx.restore();
  }
}

// ======================== 无接缝主题饼图绘制 (themed_pie) ========================

function buildWedgePath(ctx, rInner, rOuter, startDeg, endDeg) {
  const a0 = deg2rad(startDeg);
  const a1 = deg2rad(endDeg);
  ctx.beginPath();
  if (rInner <= 0) {
    ctx.moveTo(CX, CY);
    ctx.arc(CX, CY, rOuter, a0, a1, false);
    ctx.closePath();
  } else {
    ctx.arc(CX, CY, rOuter, a0, a1, false);
    ctx.arc(CX, CY, rInner, a1, a0, true);
    ctx.closePath();
  }
}

function drawDaisy(ctx, dx, dy, scale = 1) {
  ctx.save();
  ctx.translate(dx, dy);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#FFFFFF';
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 4.2, Math.sin(a) * 4.2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSakuraPetal(ctx, x, y, ang, scale = 1, color = 'rgba(251, 207, 232, 0.85)') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -5.5);
  ctx.bezierCurveTo(4.5, -3.5, 4.5, 3.5, 0, 5.5);
  ctx.bezierCurveTo(-4.5, 3.5, -4.5, -3.5, 0, -5.5);
  ctx.fill();
  ctx.restore();
}

function drawThemedPieBackdrop(ctx, config) {
  // Pure AMOLED black base so outward feathered edges blend seamlessly into the physical watch bezel
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
}

function drawOuterEdgeFeather(ctx, rOuter) {
  const edgeR = Math.max(170, Math.min(233, rOuter || 233));
  const innerR = Math.max(120, Math.round(edgeR * 0.712)); // ~166 when rOuter=233
  const grad = ctx.createRadialGradient(CX, CY, innerR, CX, CY, edgeR);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.388, 'rgba(0, 0, 0, 0.16)'); // r ≈ 192
  grad.addColorStop(0.642, 'rgba(0, 0, 0, 0.48)'); // r ≈ 209
  grad.addColorStop(0.836, 'rgba(0, 0, 0, 0.82)'); // r ≈ 222
  grad.addColorStop(1, '#000000'); // r = 233
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
  ctx.restore();
}

function drawOzEmeraldWedge(ctx, idx) {
  if (idx === 0) {
    // Copy (top-right): Refined champagne-gold brick road + subtle sunlit amber shimmer
    const grad = ctx.createLinearGradient(238, 46, 428, 320);
    grad.addColorStop(0, '#F5D061');
    grad.addColorStop(0.38, '#D49A2A');
    grad.addColorStop(0.78, '#A97118');
    grad.addColorStop(1, '#6E420A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    const sun = ctx.createRadialGradient(274, 88, 6, 274, 88, 130);
    sun.addColorStop(0, 'rgba(254, 249, 195, 0.42)');
    sun.addColorStop(1, 'rgba(212, 154, 42, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    ctx.save();
    ctx.strokeStyle = 'rgba(110, 66, 10, 0.20)';
    ctx.lineWidth = 1.4;
    for (const r of [72, 102, 132, 162, 192]) {
      ctx.beginPath();
      ctx.arc(CX, CY, r, deg2rad(272), deg2rad(388));
      ctx.stroke();
    }
    for (let row = 0; row < 4; row++) {
      const r0 = 72 + row * 30;
      const r1 = r0 + 30;
      const offset = row % 2 === 0 ? 12 : 26;
      for (let d = 278 + offset; d < 386; d += 26) {
        const a = deg2rad(d);
        ctx.beginPath();
        ctx.moveTo(CX + Math.cos(a) * r0, CY + Math.sin(a) * r0);
        ctx.lineTo(CX + Math.cos(a) * r1, CY + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    ctx.restore();

    for (const [sx, sy, sr] of [[268, 92, 5.5], [380, 124, 5], [388, 224, 5.5], [286, 250, 4.5]]) {
      drawSparkle(ctx, sx, sy, sr, 'rgba(254, 249, 195, 0.85)');
    }
  } else if (idx === 1) {
    // Delete (top-left): Deep atmospheric emerald-teal sky + crystal silhouettes
    const grad = ctx.createLinearGradient(56, 46, 228, 300);
    grad.addColorStop(0, '#0B3B3C');
    grad.addColorStop(0.45, '#166467');
    grad.addColorStop(0.85, '#1D7874');
    grad.addColorStop(1, '#124E4F');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    const glow = ctx.createRadialGradient(148, 232, 10, 148, 232, 132);
    glow.addColorStop(0, 'rgba(94, 234, 212, 0.28)');
    glow.addColorStop(1, 'rgba(22, 100, 103, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    drawSoftCloud(ctx, 124, 96, 0.85, 'rgba(204, 251, 241, 0.22)');
    drawSoftCloud(ctx, 194, 82, 0.65, 'rgba(254, 243, 199, 0.18)');

    ctx.save();
    ctx.fillStyle = 'rgba(7, 36, 38, 0.56)';
    const spires = [
      [74, 232, 13, 66],
      [92, 212, 15, 86],
      [110, 224, 13, 74],
      [158, 234, 14, 64],
      [176, 218, 16, 80],
    ];
    for (const [tx, ty, tw, th] of spires) {
      ctx.fillRect(tx, ty, tw, th);
      ctx.beginPath();
      ctx.moveTo(tx - 2, ty);
      ctx.lineTo(tx + tw / 2, ty - 18);
      ctx.lineTo(tx + tw + 2, ty);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(245, 208, 97, 0.45)';
      ctx.fillRect(tx + tw * 0.35, ty + 10, tw * 0.3, 6);
      ctx.fillStyle = 'rgba(7, 36, 38, 0.56)';
    }
    ctx.restore();

    for (const [sx, sy, sr] of [[186, 114, 4.5], [88, 152, 5], [164, 258, 4]]) {
      drawSparkle(ctx, sx, sy, sr, 'rgba(245, 208, 97, 0.78)');
    }
  } else {
    // Paste (bottom): Deep misty velvet-teal forest + warm golden dust sparkles
    const grad = ctx.createLinearGradient(CX, 260, CX, 456);
    grad.addColorStop(0, '#1B5E5A');
    grad.addColorStop(0.45, '#0F3D3E');
    grad.addColorStop(1, '#061B1D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    ctx.fillStyle = 'rgba(7, 32, 34, 0.58)';
    ctx.beginPath();
    ctx.moveTo(30, 345);
    ctx.quadraticCurveTo(145, 308, 233, 350);
    ctx.quadraticCurveTo(325, 390, 436, 336);
    ctx.lineTo(436, 466);
    ctx.lineTo(30, 466);
    ctx.closePath();
    ctx.fill();

    for (const [gx, gy, sc] of [[116, 344, 0.9], [148, 384, 1.0], [316, 382, 0.95], [348, 340, 0.88]]) {
      drawGrassTuft(ctx, gx, gy, sc, '#2DD4BF');
    }
    for (const [sx, sy, sr] of [[138, 358, 4.5], [176, 334, 3.8], [292, 334, 3.8], [330, 356, 4.5]]) {
      drawSparkle(ctx, sx, sy, sr, 'rgba(245, 208, 97, 0.78)');
    }
  }
}

function drawFreshMeadowWedge(ctx, idx) {
  if (idx === 0) {
    // Copy (top-right): Sunlit golden amber morning rays
    const grad = ctx.createLinearGradient(410, 72, 240, 305);
    grad.addColorStop(0, '#FDE68A');
    grad.addColorStop(0.35, '#F59E0B');
    grad.addColorStop(0.78, '#D97706');
    grad.addColorStop(1, '#9A3412');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    ctx.save();
    const sunX = 368;
    const sunY = 104;
    for (let k = 0; k < 5; k++) {
      const a0 = deg2rad(115 + k * 24);
      const a1 = a0 + deg2rad(11);
      ctx.fillStyle = 'rgba(255, 251, 235, 0.16)';
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(a0) * 230, sunY + Math.sin(a0) * 230);
      ctx.lineTo(sunX + Math.cos(a1) * 230, sunY + Math.sin(a1) * 230);
      ctx.closePath();
      ctx.fill();
    }
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 76);
    sunGlow.addColorStop(0, 'rgba(255, 251, 235, 0.90)');
    sunGlow.addColorStop(0.4, 'rgba(254, 240, 138, 0.38)');
    sunGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
    ctx.restore();

    drawSoftCloud(ctx, 276, 98, 0.65, 'rgba(255, 255, 255, 0.30)');
    drawSparkle(ctx, 384, 224, 4.5, 'rgba(255, 251, 235, 0.78)');
  } else if (idx === 1) {
    // Delete (top-left): Airy cerulean sky + crisp floating white clouds
    const grad = ctx.createLinearGradient(58, 48, 224, 296);
    grad.addColorStop(0, '#0369A1');
    grad.addColorStop(0.45, '#0284C7');
    grad.addColorStop(0.85, '#0EA5E9');
    grad.addColorStop(1, '#38BDF8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    drawSoftCloud(ctx, 118, 108, 0.95, 'rgba(255, 255, 255, 0.80)');
    drawSoftCloud(ctx, 194, 86, 0.68, 'rgba(255, 255, 255, 0.62)');
    drawSoftCloud(ctx, 94, 236, 0.82, 'rgba(255, 255, 255, 0.44)');
    drawSparkle(ctx, 174, 242, 4.5, 'rgba(255, 255, 255, 0.72)');
  } else {
    // Paste (bottom): Clean botanical mint-teal rolling hills (non-muddy modern gradient)
    const grad = ctx.createLinearGradient(CX, 260, CX, 456);
    grad.addColorStop(0, '#2DD4BF');
    grad.addColorStop(0.38, '#0D9488');
    grad.addColorStop(0.8, '#0F766E');
    grad.addColorStop(1, '#115E59');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    ctx.fillStyle = 'rgba(13, 148, 136, 0.45)';
    ctx.beginPath();
    ctx.moveTo(30, 342);
    ctx.quadraticCurveTo(145, 312, 233, 350);
    ctx.quadraticCurveTo(325, 386, 436, 336);
    ctx.lineTo(436, 466);
    ctx.lineTo(30, 466);
    ctx.closePath();
    ctx.fill();

    for (const [gx, gy, sc] of [[116, 344, 0.9], [150, 382, 1.0], [316, 380, 1.0], [348, 338, 0.9]]) {
      drawGrassTuft(ctx, gx, gy, sc, '#99F6E4');
    }
    for (const [dx, dy, sc] of [[136, 356, 0.95], [176, 390, 0.9], [294, 388, 0.9], [334, 354, 0.95]]) {
      drawDaisy(ctx, dx, dy, sc);
    }
  }
}

function drawUnderseaBubbleWedge(ctx, idx) {
  if (idx === 0) {
    // Copy (top-right): Sunny yellow porous sponge-texture with organic amber dimple pores
    const grad = ctx.createRadialGradient(316, 152, 16, 336, 186, 152);
    grad.addColorStop(0, '#FEF08A');
    grad.addColorStop(0.45, '#FACC15');
    grad.addColorStop(0.85, '#EAB308');
    grad.addColorStop(1, '#CA8A04');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Organic recessed sponge dimple pores placed around periphery so center label stays clean
    const pores = [
      [270, 96, 10.5], [316, 86, 7.5], [364, 114, 12],
      [392, 168, 9.5], [380, 232, 11.5], [336, 266, 8.5],
      [288, 246, 9], [268, 152, 7], [374, 198, 6.5],
    ];
    for (const [px, py, pr] of pores) {
      // Recessed warm amber pore fill
      ctx.fillStyle = 'rgba(180, 83, 9, 0.34)';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      // Subtle inner upper shadow for tactile 3D dimple look
      ctx.fillStyle = 'rgba(146, 64, 14, 0.24)';
      ctx.beginPath();
      ctx.arc(px - pr * 0.14, py - pr * 0.14, pr * 0.72, 0, Math.PI * 2);
      ctx.fill();
      // Soft lower-right sunlit rim catchlight
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, pr + 0.5, deg2rad(15), deg2rad(105));
      ctx.stroke();
    }
  } else if (idx === 1) {
    // Delete (top-left): Tropical turquoise aqua ocean + pastel 5-petal flower clouds & glossy rising bubbles
    const grad = ctx.createLinearGradient(74, 52, 224, 294);
    grad.addColorStop(0, '#06B6D4');
    grad.addColorStop(0.5, '#0891B2');
    grad.addColorStop(1, '#0284C7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Subtle slanting underwater light shafts
    for (const [rx, rw] of [[116, 36], [182, 42]]) {
      const ray = ctx.createLinearGradient(rx, 48, rx - 24, 250);
      ray.addColorStop(0, 'rgba(207, 250, 254, 0.30)');
      ray.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(rx - rw * 0.4, 46);
      ctx.lineTo(rx + rw * 0.4, 46);
      ctx.lineTo(rx + rw * 0.7 - 24, 258);
      ctx.lineTo(rx - rw * 0.6 - 24, 258);
      ctx.closePath();
      ctx.fill();
    }

    // Whimsical pastel 5-petal flower clouds
    drawFlowerCloud(ctx, 114, 102, 22, 'rgba(244, 114, 182, 0.46)');
    drawFlowerCloud(ctx, 194, 86, 17, 'rgba(196, 181, 253, 0.44)');
    drawFlowerCloud(ctx, 84, 222, 18, 'rgba(165, 243, 252, 0.38)');

    // Glossy rising soap bubbles
    for (const [bx, by, br] of [[176, 128, 10], [192, 106, 6], [90, 158, 9], [108, 246, 11], [158, 254, 7.5], [142, 92, 5.5]]) {
      drawGlossyBubble(ctx, bx, by, br);
    }
  } else {
    // Paste (bottom): Warm golden-sand / tropical coral-orange + geometric pineapple crosshatch & swaying kelp
    const grad = ctx.createLinearGradient(CX, 265, CX, 422);
    grad.addColorStop(0, '#FDBA74');
    grad.addColorStop(0.28, '#FB923C');
    grad.addColorStop(0.68, '#F97316');
    grad.addColorStop(1, '#C2410C');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Subtle geometric diamond pineapple crosshatch pattern
    ctx.save();
    ctx.strokeStyle = 'rgba(154, 52, 18, 0.22)';
    ctx.lineWidth = 1.4;
    for (let offset = -220; offset <= 220; offset += 24) {
      ctx.beginPath();
      ctx.moveTo(CX + offset - 90, 260);
      ctx.lineTo(CX + offset + 90, 430);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(CX + offset + 90, 260);
      ctx.lineTo(CX + offset - 90, 430);
      ctx.stroke();
    }
    ctx.restore();

    // Swaying tropical green kelp fronds along left & right flanks
    ctx.save();
    ctx.lineCap = 'round';
    for (const [kx, ky, kh, kw, col] of [
      [118, 390, 82, 8, '#10B981'],
      [138, 405, 68, 6.5, '#34D399'],
      [348, 388, 84, 8, '#10B981'],
      [328, 406, 66, 6.5, '#34D399'],
    ]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = kw;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.bezierCurveTo(kx - 12, ky - kh * 0.35, kx + 12, ky - kh * 0.7, kx - 3, ky - kh);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSakuraGardenWedge(ctx, idx) {
  if (idx === 0) {
    // Copy (top-right): Rose-pink twilight + glowing full moon
    const grad = ctx.createLinearGradient(242, 62, 412, 300);
    grad.addColorStop(0, '#9D174D');
    grad.addColorStop(0.45, '#DB2777');
    grad.addColorStop(0.85, '#EC4899');
    grad.addColorStop(1, '#F472B6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    const moonX = 356;
    const moonY = 112;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 74);
    moonGlow.addColorStop(0, 'rgba(255, 241, 242, 0.92)');
    moonGlow.addColorStop(0.45, 'rgba(251, 207, 232, 0.34)');
    moonGlow.addColorStop(1, 'rgba(236, 72, 153, 0)');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    ctx.fillStyle = '#FFF1F2';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 21, 0, Math.PI * 2);
    ctx.fill();

    drawSakuraPetal(ctx, 274, 102, 0.4, 1.0);
    drawSakuraPetal(ctx, 386, 224, -0.5, 0.9);
    drawSakuraPetal(ctx, 294, 248, 0.7, 0.85);
  } else if (idx === 1) {
    // Delete (top-left): Deep indigo-violet twilight + cherry branch silhouette
    const grad = ctx.createLinearGradient(74, 54, 224, 292);
    grad.addColorStop(0, '#1E1B4B');
    grad.addColorStop(0.5, '#3730A3');
    grad.addColorStop(1, '#6366F1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Cherry branch silhouette sweeping from upper-left
    ctx.save();
    ctx.strokeStyle = '#190B28';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(52, 162);
    ctx.quadraticCurveTo(116, 122, 198, 90);
    ctx.stroke();

    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(114, 126);
    ctx.quadraticCurveTo(136, 98, 156, 78);
    ctx.moveTo(148, 110);
    ctx.quadraticCurveTo(176, 120, 198, 118);
    ctx.stroke();

    // Soft pink sakura blossom clusters along twigs
    for (const [bx, by, br] of [[96, 128, 7], [134, 102, 8], [164, 84, 7.5], [190, 96, 6.5], [186, 120, 6], [76, 152, 6]]) {
      ctx.fillStyle = 'rgba(251, 207, 232, 0.82)';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(244, 114, 182, 0.72)';
      ctx.beginPath();
      ctx.arc(bx + 1.5, by + 1, br * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawSparkle(ctx, 94, 234, 4.5, 'rgba(238, 242, 255, 0.75)');
    drawSakuraPetal(ctx, 174, 246, 0.5, 0.9);
  } else {
    // Paste (bottom): Misty plum mountain + drifting sakura petals
    const grad = ctx.createLinearGradient(CX, 265, CX, 422);
    grad.addColorStop(0, '#6B21A8');
    grad.addColorStop(0.45, '#4C1D95');
    grad.addColorStop(1, '#240B3B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Misty twilight mountain ridges
    ctx.fillStyle = 'rgba(46, 16, 101, 0.72)';
    ctx.beginPath();
    ctx.moveTo(60, 385);
    ctx.lineTo(138, 326);
    ctx.lineTo(205, 368);
    ctx.lineTo(318, 322);
    ctx.lineTo(410, 382);
    ctx.lineTo(410, 435);
    ctx.lineTo(60, 435);
    ctx.closePath();
    ctx.fill();

    // Soft lavender mist veil
    const mist = ctx.createLinearGradient(CX, 355, CX, 422);
    mist.addColorStop(0, 'rgba(245, 208, 254, 0)');
    mist.addColorStop(1, 'rgba(245, 208, 254, 0.16)');
    ctx.fillStyle = mist;
    ctx.fillRect(60, 350, 350, 80);

    for (const [px, py, ang, sc] of [[132, 328, 0.4, 0.95], [166, 388, -0.5, 1.05], [296, 386, 0.6, 1.0], [336, 330, -0.3, 0.9], [142, 362, 0.9, 0.75]]) {
      drawSakuraPetal(ctx, px, py, ang, sc);
    }
  }
}

function drawSunsetOceanWedge(ctx, idx) {
  if (idx === 0) {
    // Copy (top-right): Coral-gold sunset + glowing sun
    const grad = ctx.createLinearGradient(250, 60, 405, 295);
    grad.addColorStop(0, '#BE185D');
    grad.addColorStop(0.42, '#EA580C');
    grad.addColorStop(0.82, '#F97316');
    grad.addColorStop(1, '#F59E0B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    const sunX = 356;
    const sunY = 116;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 82);
    sunGlow.addColorStop(0, 'rgba(254, 240, 138, 0.96)');
    sunGlow.addColorStop(0.42, 'rgba(251, 146, 60, 0.45)');
    sunGlow.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 23, 0, Math.PI * 2);
    ctx.fill();

    // Warm sunset cloud ribbons
    ctx.fillStyle = 'rgba(254, 215, 170, 0.28)';
    ctx.beginPath();
    ctx.roundRect(262, 92, 54, 8, 4);
    ctx.roundRect(334, 240, 62, 7, 3.5);
    ctx.fill();
  } else if (idx === 1) {
    // Delete (top-left): Twilight violet dusk
    const grad = ctx.createLinearGradient(74, 52, 224, 296);
    grad.addColorStop(0, '#1E1B4B');
    grad.addColorStop(0.48, '#4C1D95');
    grad.addColorStop(0.85, '#7E22CE');
    grad.addColorStop(1, '#9D174D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Dusk cloud bands & early evening stars
    drawSoftCloud(ctx, 118, 108, 0.8, 'rgba(244, 114, 182, 0.24)');
    drawSoftCloud(ctx, 182, 246, 0.72, 'rgba(196, 181, 253, 0.22)');
    for (const [sx, sy, sr] of [[96, 152, 1.5], [178, 92, 1.8], [156, 78, 1.3]]) {
      ctx.fillStyle = 'rgba(254, 249, 195, 0.85)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSparkle(ctx, 192, 118, 4.5, 'rgba(254, 240, 138, 0.8)');
  } else {
    // Paste (bottom): Layered turquoise-to-indigo shimmering ocean waves
    const grad = ctx.createLinearGradient(CX, 265, CX, 422);
    grad.addColorStop(0, '#0EA5E9');
    grad.addColorStop(0.38, '#0369A1');
    grad.addColorStop(0.75, '#1E3A8A');
    grad.addColorStop(1, '#0F172A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    for (const [wy, amp, col, crest] of [
      [318, 8, 'rgba(3, 105, 161, 0.55)', 'rgba(186, 230, 253, 0.30)'],
      [356, 9, 'rgba(30, 58, 138, 0.65)', 'rgba(125, 211, 252, 0.25)'],
      [392, 7, 'rgba(15, 23, 42, 0.75)', 'rgba(147, 197, 253, 0.22)'],
    ]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(65, wy);
      for (let x = 65; x <= 405; x += 22) {
        ctx.lineTo(x, wy + Math.sin(x * 0.045 + wy) * amp);
      }
      ctx.lineTo(405, 435);
      ctx.lineTo(65, 435);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = crest;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 65; x <= 405; x += 22) {
        const yPos = wy + Math.sin(x * 0.045 + wy) * amp;
        if (x === 65) ctx.moveTo(x, yPos);
        else ctx.lineTo(x, yPos);
      }
      ctx.stroke();
    }

    // Golden sunset shimmer reflections near top of water
    ctx.fillStyle = 'rgba(253, 224, 71, 0.42)';
    for (const [ry, rw] of [[284, 58], [295, 42], [306, 28]]) {
      ctx.beginPath();
      ctx.roundRect(CX - rw / 2, ry, rw, 2.8, 1.4);
      ctx.fill();
    }
  }
}

function drawStarryCampWedge(ctx, idx) {
  if (idx === 0) {
    // Copy (top-right): Warm amber-obsidian campfire glow & embers
    const grad = ctx.createRadialGradient(272, 212, 12, 344, 168, 165);
    grad.addColorStop(0, '#EA580C');
    grad.addColorStop(0.4, '#B45309');
    grad.addColorStop(0.75, '#78350F');
    grad.addColorStop(1, '#2A1205');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Warm campfire hearth glow
    const emberGlow = ctx.createRadialGradient(284, 232, 4, 284, 232, 76);
    emberGlow.addColorStop(0, 'rgba(253, 224, 71, 0.48)');
    emberGlow.addColorStop(0.55, 'rgba(249, 115, 22, 0.18)');
    emberGlow.addColorStop(1, 'rgba(42, 18, 5, 0)');
    ctx.fillStyle = emberGlow;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Rising embers & warm sparks
    for (const [ex, ey, er, col] of [
      [272, 102, 2.2, '#FDE047'], [312, 86, 1.8, '#FB923C'],
      [368, 116, 2.4, '#FEF08A'], [388, 188, 2.0, '#FB923C'],
      [366, 238, 2.5, '#FDE047'], [288, 246, 2.0, '#FDBA74'],
    ]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSparkle(ctx, 358, 104, 5.5, 'rgba(254, 240, 138, 0.88)');
    drawSparkle(ctx, 276, 128, 4.5, 'rgba(253, 186, 116, 0.78)');
  } else if (idx === 1) {
    // Delete (top-left): Deep midnight starry sky + crescent moon
    const grad = ctx.createLinearGradient(74, 52, 224, 294);
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.45, '#0F172A');
    grad.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Crescent moon
    ctx.save();
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(112, 106, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#070E21';
    ctx.beginPath();
    ctx.arc(119, 101, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Twinkling stars
    for (const [sx, sy, sr] of [[168, 86, 1.8], [198, 104, 1.4], [84, 166, 1.6], [96, 234, 1.8], [168, 248, 1.5], [148, 118, 1.2]]) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSparkle(ctx, 182, 112, 5, '#BAE6FD');
    drawSparkle(ctx, 94, 212, 4.5, '#FEF08A');
  } else {
    // Paste (bottom): Deep night pine forest silhouette
    const grad = ctx.createLinearGradient(CX, 265, CX, 422);
    grad.addColorStop(0, '#1E293B');
    grad.addColorStop(0.5, '#0F172A');
    grad.addColorStop(1, '#040814');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Pine tree silhouettes flanking the lower horizon
    ctx.fillStyle = '#020617';
    for (const [px, py, ph] of [[116, 385, 58], [144, 404, 52], [174, 415, 42], [292, 414, 44], [322, 402, 54], [350, 384, 58]]) {
      ctx.beginPath();
      ctx.moveTo(px, py - ph);
      ctx.lineTo(px - ph * 0.34, py);
      ctx.lineTo(px + ph * 0.34, py);
      ctx.closePath();
      ctx.fill();
    }
    // Subtle moonlit mist sparkles above treeline
    drawSparkle(ctx, 134, 316, 4, 'rgba(148, 163, 184, 0.65)');
    drawSparkle(ctx, 332, 318, 4, 'rgba(148, 163, 184, 0.65)');
  }
}

function drawMinimalPieWedge(ctx, idx, sec) {
  const midRad = deg2rad(BASE_SECTORS[idx].mid);
  const gx = CX + Math.cos(midRad) * 92;
  const gy = CY + Math.sin(midRad) * 92;
  const grad = ctx.createRadialGradient(gx, gy, 10, CX, CY, 195);
  grad.addColorStop(0, sec.accentColor || sec.color);
  grad.addColorStop(0.32, sec.color);
  grad.addColorStop(1, hexToRgba(sec.color, 0.72));
  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
}

function drawTactileOrangeWedge(ctx, idx) {
  // Subtle warm porcelain-stone tonal differentiation across the 3 sectors (zero seams)
  const tones = [
    ['#F5F2F0', '#EBE6E2', '#DDD7D2'],
    ['#EAE5E1', '#DFD9D4', '#D0C9C4'],
    ['#DFD9D4', '#D3CCC7', '#C4BCB6'],
  ];
  const [c0, c1, c2] = tones[idx] || tones[0];
  const baseGrad = ctx.createLinearGradient(70, 50, 396, 416);
  baseGrad.addColorStop(0, c0);
  baseGrad.addColorStop(0.55, c1);
  baseGrad.addColorStop(1, c2);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Crisp diagonal triangle/diamond geometric woven pattern
  ctx.save();
  const step = 18;
  for (let y = 40; y < 430; y += step) {
    for (let x = 40; x < 430; x += step) {
      const parity = ((Math.floor(x / step) + Math.floor(y / step)) & 1) === 0;
      // Upper-left triangle facet
      ctx.fillStyle = parity ? 'rgba(255, 255, 255, 0.34)' : 'rgba(120, 113, 108, 0.08)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + step, y);
      ctx.lineTo(x, y + step);
      ctx.closePath();
      ctx.fill();

      // Lower-right triangle facet
      ctx.fillStyle = parity ? 'rgba(120, 113, 108, 0.13)' : 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(x + step, y);
      ctx.lineTo(x + step, y + step);
      ctx.lineTo(x, y + step);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Fine precision diamond weave lines
  ctx.strokeStyle = 'rgba(87, 83, 78, 0.09)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let d = -380; d <= 440; d += step) {
    ctx.moveTo(40 + d, 40);
    ctx.lineTo(430 + d, 430);
    ctx.moveTo(40 + d, 430);
    ctx.lineTo(430 + d, 40);
  }
  ctx.stroke();

  // Subtle sculpted convex silver-gray bevel sheen across the dome
  const sheen = ctx.createRadialGradient(CX - 54, CY - 62, 16, CX, CY, 196);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
  sheen.addColorStop(0.58, 'rgba(255, 255, 255, 0.04)');
  sheen.addColorStop(1, 'rgba(41, 37, 36, 0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
  ctx.restore();
}

function drawTactileMonoWedge(ctx, idx) {
  // Sculpted convex ceramic off-white / light-gray surfaces
  const palettes = [
    ['#F8F9FB', '#F2F3F5', '#E2E5EB'],
    ['#F1F2F6', '#E8EAEE', '#D8DCE3'],
    ['#E8EAEF', '#DFE2E8', '#CFD4DD'],
  ];
  const [c0, c1, c2] = palettes[idx] || palettes[0];
  const grad = ctx.createLinearGradient(68, 48, 398, 418);
  grad.addColorStop(0, c0);
  grad.addColorStop(0.55, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Subtle ceramic dome specular crown highlight + lower soft bevel
  const dome = ctx.createRadialGradient(CX - 56, CY - 66, 12, CX, CY, 198);
  dome.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
  dome.addColorStop(0.52, 'rgba(255, 255, 255, 0.08)');
  dome.addColorStop(1, 'rgba(15, 23, 42, 0.12)');
  ctx.fillStyle = dome;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
}

function drawTactilePressedWedge(ctx, theme, idx, sec, clipInner, rOuter, startDeg, endDeg, rot) {
  const midRad = deg2rad((startDeg + endDeg) / 2);

  if (theme === 'tactile_orange') {
    // 1. Vivid Safety Orange recessed cavity revealed beneath the depressed sector
    ctx.save();
    buildWedgePath(ctx, clipInner, rOuter, startDeg, endDeg);
    ctx.clip();

    const cavGrad = ctx.createRadialGradient(
      CX + Math.cos(midRad) * (rOuter * 0.85),
      CY + Math.sin(midRad) * (rOuter * 0.85),
      8,
      CX,
      CY,
      rOuter + 12
    );
    cavGrad.addColorStop(0, '#FF6B1A');
    cavGrad.addColorStop(0.5, '#FF5400');
    cavGrad.addColorStop(1, '#D93E00');
    ctx.fillStyle = cavGrad;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Deep concave inner rim shadow along the outer wall of the orange cavity
    ctx.strokeStyle = 'rgba(72, 14, 0, 0.45)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(CX, CY, rOuter - 1, deg2rad(startDeg), deg2rad(endDeg));
    ctx.stroke();

    // 2. Depressed woven stone cap shifted inward, exposing a thick glowing orange crescent inside the unfeathered rim
    const insetR = Math.max(13, Math.round(rOuter * 0.103)); // 24px at rOuter=233
    const insetDeg = 3.2;
    const shiftX = -Math.cos(midRad) * 6.5;
    const shiftY = -Math.sin(midRad) * 6.5 + 1.8;

    ctx.save();
    ctx.shadowColor = 'rgba(130, 28, 0, 0.58)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = Math.cos(midRad) * 3;
    ctx.shadowOffsetY = Math.sin(midRad) * 3;
    buildWedgePath(ctx, clipInner + 2, rOuter - insetR, startDeg + insetDeg, endDeg - insetDeg);
    ctx.fillStyle = '#D5CFCB';
    ctx.fill();
    ctx.restore();

    ctx.save();
    buildWedgePath(ctx, clipInner + 2, rOuter - insetR, startDeg + insetDeg, endDeg - insetDeg);
    ctx.clip();
    ctx.translate(shiftX, shiftY);
    if (rot !== 0) {
      ctx.translate(CX, CY);
      ctx.rotate(deg2rad(rot));
      ctx.translate(-CX, -CY);
    }
    drawTactileOrangeWedge(ctx, idx);
    ctx.restore();

    // Depressed shadow + warm orange under-glow bouncing onto the depressed cap rim
    ctx.save();
    buildWedgePath(ctx, clipInner + 2, rOuter - insetR, startDeg + insetDeg, endDeg - insetDeg);
    ctx.fillStyle = 'rgba(41, 37, 36, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 110, 36, 0.65)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    return;
  }

  // tactile_mono: physically sunken matte gray concave press depression with deep dark inner shadow
  ctx.save();
  buildWedgePath(ctx, clipInner, rOuter, startDeg, endDeg);
  ctx.clip();

  const sunkGrad = ctx.createLinearGradient(CX - rOuter, CY - rOuter, CX + rOuter, CY + rOuter);
  sunkGrad.addColorStop(0, '#B8BDC8');
  sunkGrad.addColorStop(0.5, '#CFD2D8');
  sunkGrad.addColorStop(1, '#DCE0E8');
  ctx.fillStyle = sunkGrad;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Deep concave inner shadow along radial lips & visible curved wall
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.44)';
  ctx.lineWidth = 12;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.50)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = -Math.cos(midRad) * 3.5;
  ctx.shadowOffsetY = -Math.sin(midRad) * 3.5 + 2.5;
  buildWedgePath(ctx, clipInner - 1, Math.min(rOuter + 2, 204), startDeg, endDeg);
  ctx.stroke();
  ctx.restore();

  const innerShade = ctx.createRadialGradient(CX, CY, 140, CX, CY, 206);
  innerShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  innerShade.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = innerShade;
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  ctx.restore();
}

function drawThemedWedgeArt(ctx, theme, idx, sec) {
  switch (theme) {
    case 'tactile_orange':
      drawTactileOrangeWedge(ctx, idx);
      break;
    case 'tactile_mono':
      drawTactileMonoWedge(ctx, idx);
      break;
    case 'oz_emerald':
      drawOzEmeraldWedge(ctx, idx);
      break;
    case 'fresh_meadow':
      drawFreshMeadowWedge(ctx, idx);
      break;
    case 'undersea_bubble':
      drawUnderseaBubbleWedge(ctx, idx);
      break;
    case 'sakura_garden':
      drawSakuraGardenWedge(ctx, idx);
      break;
    case 'sunset_ocean':
      drawSunsetOceanWedge(ctx, idx);
      break;
    case 'starry_camp':
      drawStarryCampWedge(ctx, idx);
      break;
    case 'minimal':
    default:
      drawMinimalPieWedge(ctx, idx, sec);
      break;
  }
}

function isDarkHex(hex) {
  if (!hex || typeof hex !== 'string') return false;
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return false;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) < 130;
}

function drawThemedPieSectors(ctx, config, simState) {
  const { geometry, colors, sectors, scenicTheme } = config;
  const rOuter = geometry.outerRadius ?? 233;
  const rInner = geometry.innerRadius ?? 36;
  const rot = geometry.rotationDeg || 0;
  const gap = geometry.sectorGapDeg || 0;
  const halfGap = gap / 2;
  const clipInner = rInner > 0 ? Math.max(0, rInner - 1.5) : 0;
  const isTactile = scenicTheme === 'tactile_orange' || scenicTheme === 'tactile_mono';

  // Ordered overlap [2, 1, 0] eliminates HTML5 Canvas subpixel anti-aliasing hairlines between touching wedges
  const drawOrder = [2, 1, 0];
  for (const i of drawOrder) {
    const sec = sectors[i];
    const base = BASE_SECTORS[i];
    const exactStart = base.start + rot + halfGap;
    const exactEnd = base.end + rot - halfGap;
    if (exactEnd <= exactStart) continue;

    let clipStart = exactStart;
    let clipEnd = exactEnd;
    if (gap === 0) {
      if (i === 2) {
        clipStart -= 0.8;
        clipEnd += 0.8;
      } else if (i === 1) {
        clipEnd += 0.8;
      }
    }

    ctx.save();
    buildWedgePath(ctx, clipInner, rOuter, clipStart, clipEnd);
    ctx.clip();

    if (rot !== 0) {
      ctx.translate(CX, CY);
      ctx.rotate(deg2rad(rot));
      ctx.translate(-CX, -CY);
    }
    drawThemedWedgeArt(ctx, scenicTheme || 'minimal', i, sec);
    ctx.restore();
  }

  // First draw any pressed/hover wedge fills under the edge feather so pressed states feather smoothly too
  for (let i = 0; i < 3; i++) {
    const sec = sectors[i];
    const base = BASE_SECTORS[i];
    const startDeg = base.start + rot + halfGap;
    const endDeg = base.end + rot - halfGap;
    if (endDeg <= startDeg) continue;

    const isHighlighted = simState.highlightSector === i;
    const isHovered = simState.hoverSector === i && !isHighlighted;
    const midRad = deg2rad((startDeg + endDeg) / 2);
    const contentR = i === 2 ? Math.min(90, rOuter * 0.48) : (rInner > 0 ? Math.min(122, (rInner + rOuter) * 0.47) : rOuter * 0.56);
    const tx = CX + Math.cos(midRad) * contentR;
    const ty = CY + Math.sin(midRad) * contentR;

    if (isHighlighted) {
      if (isTactile) {
        drawTactilePressedWedge(ctx, scenicTheme, i, sec, clipInner, rOuter, startDeg, endDeg, rot);
      } else {
        ctx.save();
        const outerBloom = ctx.createRadialGradient(tx, ty, 14, tx, ty, 130);
        outerBloom.addColorStop(0, hexToRgba(colors.flash || '#FFFFFF', 0.42));
        outerBloom.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = outerBloom;
        ctx.beginPath();
        ctx.arc(tx, ty, 130, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        buildWedgePath(ctx, clipInner, rOuter, startDeg, endDeg);
        const flashGrad = ctx.createRadialGradient(tx, ty, 10, tx, ty, rOuter * 0.72);
        flashGrad.addColorStop(0, hexToRgba(colors.flash || '#FFFFFF', 0.96));
        flashGrad.addColorStop(1, hexToRgba(colors.flash || '#FFFFFF', 0.78));
        ctx.fillStyle = flashGrad;
        ctx.fill();
        ctx.restore();
      }
    } else if (isHovered) {
      ctx.save();
      buildWedgePath(ctx, clipInner, rOuter, startDeg, endDeg);
      ctx.fillStyle = isTactile ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
      ctx.restore();
    }
  }

  // Smooth outward edge feathering into the physical #000000 AMOLED bezel
  drawOuterEdgeFeather(ctx, rOuter);

  // Crisp enlarged icons & bold legible labels at thumb-friendly centroids
  for (let i = 0; i < 3; i++) {
    const sec = sectors[i];
    const base = BASE_SECTORS[i];
    const startDeg = base.start + rot + halfGap;
    const endDeg = base.end + rot - halfGap;
    if (endDeg <= startDeg) continue;

    const isHighlighted = simState.highlightSector === i;
    const isLongDeleting = isHighlighted && simState.blueLongPress && sec.longPressRepeat;

    const midRad = deg2rad((startDeg + endDeg) / 2);
    const contentR = i === 2 ? Math.min(90, rOuter * 0.48) : (rInner > 0 ? Math.min(122, (rInner + rOuter) * 0.47) : rOuter * 0.56);
    const pressOffsetX = isHighlighted && isTactile ? -Math.cos(midRad) * (scenicTheme === 'tactile_orange' ? 5 : 2.5) : 0;
    const pressOffsetY = isHighlighted && isTactile ? -Math.sin(midRad) * (scenicTheme === 'tactile_orange' ? 5 : 2.5) + 2 : 0;
    const tx = CX + Math.cos(midRad) * contentR + pressOffsetX;
    const ty = CY + Math.sin(midRad) * contentR + pressOffsetY;

    const fg = isHighlighted
      ? isTactile
        ? (scenicTheme === 'tactile_orange' ? '#1C1917' : '#181A1F')
        : '#0F172A'
      : sec.textColor || '#FFFFFF';
    const fgIsDark = isDarkHex(fg);
    const mode = sec.labelMode || 'icon+text';

    if (mode !== 'none') {
      ctx.save();
      ctx.shadowColor = fgIsDark ? 'rgba(255, 255, 255, 0.55)' : 'rgba(0, 0, 0, 0.52)';
      ctx.shadowBlur = fgIsDark ? 3 : 7;
      ctx.shadowOffsetY = fgIsDark ? 1 : 1.5;

      const showIcon = (mode === 'icon+text' || mode === 'icon') && sec.icon && sec.icon !== 'none';
      const showText = mode === 'icon+text' || mode === 'text';

      if (showIcon && showText) {
        drawVectorIcon(ctx, sec.icon, tx, ty - 16, 32, fg, false);
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 16px "Inter", "PingFang SC", sans-serif';
        ctx.fillText(sec.label || '', tx, ty + 13);
        if (sec.sublabel) {
          ctx.fillStyle =
            isHighlighted && scenicTheme === 'tactile_orange'
              ? '#EA580C'
              : fgIsDark
              ? hexToRgba(fg, 0.72)
              : hexToRgba(fg, 0.84);
          ctx.font = '700 11px "JetBrains Mono", "PingFang SC", sans-serif';
          ctx.fillText(sec.sublabel, tx, ty + 28);
        }
      } else if (showIcon) {
        drawVectorIcon(ctx, sec.icon, tx, ty, 36, fg, false);
      } else if (showText) {
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 16px "Inter", "PingFang SC", sans-serif';
        ctx.fillText(sec.label || '', tx, sec.sublabel ? ty - 6 : ty);
        if (sec.sublabel) {
          ctx.fillStyle = fgIsDark ? 'rgba(66, 32, 6, 0.78)' : hexToRgba(fg, 0.84);
          ctx.font = '700 11px "JetBrains Mono", "PingFang SC", sans-serif';
          ctx.fillText(sec.sublabel, tx, ty + 13);
        }
      }
      ctx.restore();

      if (isLongDeleting && simState.deleteRepeatCount > 1) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.beginPath();
        ctx.roundRect(tx - 20, ty - 52, 40, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`×${simState.deleteRepeatCount}`, tx, ty - 43);
        ctx.restore();
      }
    }
  }

  // Respect explicit user overrides if they enable outer ring or dividers in customizer
  if (geometry.showOuterRing) {
    ctx.save();
    ctx.strokeStyle = colors.ring;
    ctx.lineWidth = geometry.borderWidth || 1.5;
    ctx.beginPath();
    ctx.arc(CX, CY, rOuter, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (gap === 0 && geometry.borderWidth > 0) {
    ctx.save();
    ctx.strokeStyle = colors.divider || '#FFFFFF';
    ctx.lineWidth = geometry.borderWidth;
    for (const aDeg of [270, 150, 30]) {
      const a = deg2rad(aDeg + rot);
      ctx.beginPath();
      ctx.moveTo(CX + Math.cos(a) * rInner, CY + Math.sin(a) * rInner);
      ctx.lineTo(CX + Math.cos(a) * rOuter, CY + Math.sin(a) * rOuter);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ======================== 经典饼图绘制 (仅 pie 模式) ========================

function drawClassicPieSectors(ctx, config, simState) {
  const { geometry, colors, sectors } = config;
  const rOuter = geometry.outerRadius;
  const rInner = geometry.innerRadius;
  const rot = geometry.rotationDeg;
  const gap = geometry.sectorGapDeg;
  const halfGap = gap / 2;

  for (let i = 0; i < 3; i++) {
    const sec = sectors[i];
    const base = BASE_SECTORS[i];
    const startDeg = base.start + rot + halfGap;
    const endDeg = base.end + rot - halfGap;
    if (endDeg <= startDeg) continue;

    const a0 = deg2rad(startDeg);
    const a1 = deg2rad(endDeg);
    const isHighlighted = simState.highlightSector === i;
    const isHovered = simState.hoverSector === i && !isHighlighted;
    const isLongDeleting = isHighlighted && simState.blueLongPress && sec.longPressRepeat;

    ctx.save();
    ctx.beginPath();
    if (rInner <= 0) {
      ctx.moveTo(CX, CY);
      ctx.arc(CX, CY, rOuter, a0, a1, false);
      ctx.closePath();
    } else {
      ctx.arc(CX, CY, rOuter, a0, a1, false);
      ctx.arc(CX, CY, rInner, a1, a0, true);
      ctx.closePath();
    }
    ctx.fillStyle = isHighlighted ? colors.flash || '#FFFFFF' : sec.color;
    ctx.fill();

    if (isHovered) {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fill();
    }

    const midRad = deg2rad((startDeg + endDeg) / 2);
    const contentR = rInner > 0 ? (rInner + rOuter) / 2 : rOuter * 0.58;
    const tx = CX + Math.cos(midRad) * contentR;
    const ty = CY + Math.sin(midRad) * contentR;
    const fg = isHighlighted ? '#111827' : sec.textColor || '#FFFFFF';
    const mode = sec.labelMode || 'none';

    if (mode !== 'none') {
      const showIcon = (mode === 'icon+text' || mode === 'icon') && sec.icon !== 'none';
      const showText = mode === 'icon+text' || mode === 'text';
      if (showIcon && showText) {
        drawVectorIcon(ctx, sec.icon, tx, ty - 14, 24, fg, false);
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 13px "Inter", sans-serif';
        ctx.fillText(sec.label || '', tx, ty + 11);
      } else if (showIcon) {
        drawVectorIcon(ctx, sec.icon, tx, ty, 30, fg, false);
      } else if (showText) {
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 14px "Inter", sans-serif';
        ctx.fillText(sec.label || '', tx, ty);
      }
      if (isLongDeleting && simState.deleteRepeatCount > 1) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`×${simState.deleteRepeatCount}`, tx, ty - 34);
      }
    }
    ctx.restore();
  }

  if (geometry.showOuterRing) {
    ctx.save();
    ctx.strokeStyle = colors.ring;
    ctx.lineWidth = geometry.borderWidth || 2;
    ctx.beginPath();
    ctx.arc(CX, CY, rOuter, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (gap === 0 && geometry.borderWidth > 0) {
    ctx.save();
    ctx.strokeStyle = colors.divider || '#FFFFFF';
    ctx.lineWidth = geometry.borderWidth;
    for (const aDeg of [270, 150, 30]) {
      const a = deg2rad(aDeg + rot);
      ctx.beginPath();
      ctx.moveTo(CX + Math.cos(a) * rInner, CY + Math.sin(a) * rInner);
      ctx.lineTo(CX + Math.cos(a) * rOuter, CY + Math.sin(a) * rOuter);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ======================== 中心枢纽 & 状态栏 ========================

function drawCenterHub(ctx, config, simState) {
  const { geometry, colors, center, layoutMode } = config;
  const rInner = geometry.innerRadius;

  if (rInner > 0) {
    ctx.save();
    const isThemedPie = layoutMode === 'themed_pie';
    const hubR = isThemedPie ? rInner : rInner - 2;
    if (isThemedPie) {
      const isLightHub = !isDarkHex(colors.centerBg || '#0F172A');
      ctx.shadowColor = isLightHub ? 'rgba(41, 37, 36, 0.24)' : 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = isLightHub ? 2 : 0;
      const hubGrad = ctx.createRadialGradient(CX - hubR * 0.28, CY - hubR * 0.28, 3, CX, CY, hubR);
      if (isLightHub) {
        hubGrad.addColorStop(0, '#FFFFFF');
        hubGrad.addColorStop(0.55, colors.centerBg || '#F2F3F5');
        hubGrad.addColorStop(1, '#CBC8C4');
      } else {
        hubGrad.addColorStop(0, hexToRgba(colors.centerBg || '#0F172A', 0.96));
        hubGrad.addColorStop(1, '#04070D');
      }
      ctx.fillStyle = hubGrad;
    } else {
      ctx.fillStyle = hexToRgba(colors.centerBg || '#0F172A', layoutMode === 'pie' ? 1 : 0.82);
    }
    ctx.beginPath();
    ctx.arc(CX, CY, hubR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.strokeStyle = hexToRgba(colors.ring || '#FFFFFF', isThemedPie ? 0.36 : 0.45);
    ctx.lineWidth = isThemedPie ? 1.3 : 1.6;
    ctx.stroke();

    if (center.showBleDot) {
      const dotColor =
        simState.bleState === 'connected'
          ? colors.bleConnected
          : simState.bleState === 'advertising'
          ? colors.bleAdvertising
          : '#64748B';
      ctx.fillStyle = dotColor;
      ctx.beginPath();
      ctx.arc(CX, CY - rInner * 0.56, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (center.mode === 'clock') {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      ctx.fillStyle = colors.centerText || '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText(`${hh}:${mm}`, CX, CY - 2);
      ctx.fillStyle = hexToRgba(colors.centerText || '#FFFFFF', 0.68);
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText(`${ss}s`, CX, CY + 14);
    } else if (center.mode === 'lastAction') {
      const label = simState.lastActionGlyph || center.text || 'SW';
      ctx.fillStyle = simState.lastActionGlyph ? colors.dsColor || '#38BDF8' : colors.centerText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = simState.lastActionGlyph
        ? '700 18px "JetBrains Mono", "Inter", sans-serif'
        : '700 13px "JetBrains Mono", "Inter", sans-serif';
      ctx.fillText(label, CX, CY + 2);
    } else if (center.mode === 'text') {
      ctx.fillStyle = colors.centerText || '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 13px "Inter", sans-serif';
      ctx.fillText(center.text || 'StopWatch', CX, CY + 2);
    }
    ctx.restore();
  } else if (center.mode !== 'none') {
    ctx.save();
    ctx.fillStyle = colors.centerText || '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    const txt =
      center.mode === 'lastAction' && simState.lastActionGlyph
        ? simState.lastActionGlyph
        : center.text || 'StopWatch';
    ctx.fillText(txt, CX, CY);
    ctx.restore();
  }
}

function drawTopBleStatus(ctx, config, simState) {
  const { status, colors, style } = config;
  if (style !== 'original') {
    // Subtle top pull-down grabber affordance
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.beginPath();
    ctx.roundRect(CX - 14, 7, 28, 3, 1.5);
    ctx.fill();
    ctx.restore();
  }
  if (!status.showBleTop) return;

  const isConn = simState.bleState === 'connected';
  const isAdv = simState.bleState === 'advertising';
  const dotColor = isConn ? colors.bleConnected : isAdv ? colors.bleAdvertising : '#64748B';
  const text = isConn ? 'BLE OK' : isAdv ? 'BLE ADV' : 'BLE OFF';
  const combineBattery = status.balanceStyle === 'wave' && style !== 'original' && status.showBattery;

  ctx.save();
  const y = 26;
  const pillW = combineBattery ? 154 : 88;
  const pillH = 20;
  const pillX = CX - pillW / 2;

  ctx.fillStyle = 'rgba(10, 14, 23, 0.80)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(pillX, y - pillH / 2, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.stroke();

  if (combineBattery) {
    // Left half: BLE dot + status
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(pillX + 14, y, 3.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 9.5px "JetBrains Mono", monospace';
    ctx.fillText(text, pillX + 22, y + 0.5);

    // Subtle divider
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(CX + 2, y - 5);
    ctx.lineTo(CX + 2, y + 5);
    ctx.stroke();

    // Right half: compact battery icon + percentage
    const level = Math.max(0, Math.min(100, Math.round(simState.batteryLevel ?? 84)));
    const charging = Boolean(simState.charging);
    let batColor = colors.batteryNormal || '#F8FAFC';
    if (charging) batColor = colors.batteryCharge || '#4ADE80';
    else if (level <= 20) batColor = colors.batteryLow || '#FB7185';

    const bw = 17;
    const bh = 9;
    const bx = CX + 11;
    const by = y - bh / 2;
    ctx.strokeStyle = batColor;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 2);
    ctx.stroke();
    ctx.fillStyle = batColor;
    ctx.fillRect(bx + bw, by + 2.5, 2, 4);
    const fillW = Math.max(2, Math.round(((bw - 4) * level) / 100));
    ctx.fillRect(bx + 2, by + 2, fillW, bh - 4);
    if (charging) {
      ctx.fillStyle = '#FACC15';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚡', bx + bw / 2, y + 0.5);
    }

    ctx.fillStyle = batColor;
    ctx.textAlign = 'left';
    ctx.font = '700 9.5px "JetBrains Mono", monospace';
    ctx.fillText(`${level}%`, bx + bw + 5, y + 0.5);
  } else {
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(CX - 28, y, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillText(text, CX - 19, y + 0.5);
  }
  ctx.restore();
}

function drawBatteryAndBalance(ctx, config, simState) {
  const { status, colors, style } = config;
  const y = status.bottomY ?? 416;
  const level = Math.max(0, Math.min(100, Math.round(simState.batteryLevel ?? 84)));
  const charging = Boolean(simState.charging);
  const dsRaw = (simState.balance ?? '').trim();

  let batColor = colors.batteryNormal || '#FFFFFF';
  if (charging) batColor = colors.batteryCharge || '#00FF00';
  else if (level <= 20) batColor = colors.batteryLow || '#FF0000';

  if (style === 'original') {
    if (status.showBattery) {
      const iconW = 40, iconH = 18, iconX = 130, iconY = y + 2, pctX = iconX + iconW + 8;
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(iconX, iconY, iconW, iconH, 3);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(iconX + iconW, iconY + 6, 3, 8);
      const fillW = Math.floor(((iconW - 6) * level) / 100);
      if (fillW > 0) {
        ctx.fillStyle = batColor;
        ctx.fillRect(iconX + 3, iconY + 3, fillW, iconH - 6);
      }
      if (charging) {
        ctx.strokeStyle = '#FFFF00';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(iconX + 22, iconY + 3);
        ctx.lineTo(iconX + 15, iconY + 11);
        ctx.lineTo(iconX + 23, iconY + 11);
        ctx.lineTo(iconX + 16, iconY + 16);
        ctx.stroke();
      }
      ctx.fillStyle = batColor;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${level}%`, pctX, y + 5);
      ctx.restore();
    }
    if (status.showBalance) {
      const balX = 236;
      ctx.save();
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = dsRaw ? colors.dsColor || '#00A3FF' : '#6E6E6E';
      ctx.fillText(dsRaw ? `DS ${dsRaw}` : 'DS --', balX, y + 5);
      ctx.restore();
    }
    return;
  }

  const showBat = status.showBattery;
  const showBal = status.showBalance;

  // Animated DeepSeek Liquid Wave Progress Bar (faithful to reference capsule UI)
  if (status.balanceStyle === 'wave' && showBal) {
    const isThemedPie = config.layoutMode === 'themed_pie';
    const pillW = 212;
    const pillH = 36;
    const pillR = 11;
    const pillX = CX - pillW / 2;
    const pillY = isThemedPie ? 376 : Math.min(378, y);
    const midY = pillY + pillH / 2;

    const balNum = parseFloat(dsRaw);
    const maxVal = Math.max(0.01, Number(simState.balanceMax) || 20);
    let ratio = 0.64; // Graceful live standby wave before BLE pushes balance
    if (dsRaw && Number.isFinite(balNum)) {
      const dynMax = Math.max(maxVal, Math.ceil(balNum / 20) * 20);
      ratio = Math.max(0.08, Math.min(0.94, balNum / dynMax));
    }
    const phase = Number(simState.wavePhase) || 0;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    const trackGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY);
    trackGrad.addColorStop(0, '#131823');
    trackGrad.addColorStop(1, '#0A0D14');
    ctx.fillStyle = trackGrad;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, pillR);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Clip to capsule interior for animated liquid wave fill
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, pillR);
    ctx.clip();

    const fillX = pillX + pillW * ratio;
    const waveAmp = ratio > 0.92 || ratio < 0.10 ? 2.4 : 4.2;

    const liqGrad = ctx.createLinearGradient(pillX, pillY, fillX, pillY);
    liqGrad.addColorStop(0, '#7BE8B0');
    liqGrad.addColorStop(0.38, '#1358E8');
    liqGrad.addColorStop(0.84, '#1E7BFF');
    liqGrad.addColorStop(1, '#4FD1FF');

    const wavePts = [];
    for (let dy = 0; dy <= pillH; dy += 2) {
      const wx =
        fillX +
        Math.sin(dy * 0.28 + phase) * waveAmp +
        Math.cos(dy * 0.54 - phase * 1.35) * (waveAmp * 0.45);
      wavePts.push([wx, pillY + dy]);
    }

    // Soft cyan-blue light bleed extending 20px into dark unfilled track
    const bleedGrad = ctx.createLinearGradient(fillX - 4, pillY, fillX + 20, pillY);
    bleedGrad.addColorStop(0, 'rgba(56, 189, 248, 0.30)');
    bleedGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = bleedGrad;
    ctx.fillRect(fillX - 4, pillY, 24, pillH);

    // Liquid wave fill body
    ctx.fillStyle = liqGrad;
    ctx.beginPath();
    ctx.moveTo(pillX, pillY);
    for (const [wx, wy] of wavePts) {
      ctx.lineTo(wx, wy);
    }
    ctx.lineTo(pillX, pillY + pillH);
    ctx.closePath();
    ctx.fill();

    // Glowing bright cyan-white meniscus line along the wavy front
    ctx.save();
    ctx.strokeStyle = '#E0F4FF';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#38BDF8';
    ctx.shadowBlur = 7;
    ctx.beginPath();
    wavePts.forEach(([wx, wy], idx) => {
      if (idx === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    });
    ctx.stroke();
    ctx.restore();

    // 4 tiny floating bright sparkle dots near the wave edge
    const sparks = [
      [fillX + 5 + Math.sin(phase * 1.1) * 2.5, pillY + 7 + Math.cos(phase * 0.9) * 2, 1.4, '#E0F2FE'],
      [fillX - 5 + Math.cos(phase * 1.3) * 2.5, pillY + 15 + Math.sin(phase * 1.2) * 3, 1.2, '#A7F3D0'],
      [fillX + 7 + Math.sin(phase * 0.8 + 2.1) * 2, pillY + 23, 1.1, '#7DD3FC'],
      [fillX - 4 + Math.cos(phase * 1.0 + 1.1) * 2, pillY + pillH - 6, 1.2, '#E0F4FF'],
    ];
    for (const [sx, sy, sr, scol] of sparks) {
      ctx.fillStyle = scol;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle glass top highlight strip
    const gloss = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillH * 0.48);
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(pillX, pillY, pillW, pillH * 0.48);
    ctx.restore();

    // Crisp outer border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, pillR);
    ctx.stroke();

    // Crisp stacked left title & bold right value
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 1;

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 10px "Inter", sans-serif';
    ctx.fillText('DEEPSEEK', pillX + 12, pillY + 13);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.font = '700 7.5px "Inter", sans-serif';
    ctx.fillText('BALANCE', pillX + 12, pillY + 25.5);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 14.5px "JetBrains Mono", "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(dsRaw ? `¥${dsRaw}` : '--', pillX + pillW - 12, pillY + 18.5);
    ctx.restore();

    ctx.restore();
    return;
  }

  if (!showBat && !showBal) return;

  ctx.save();
  const isThemedPie = config.layoutMode === 'themed_pie';
  const rOuter = config.geometry?.outerRadius ?? 186;
  const pillW = showBat && showBal ? (isThemedPie ? 172 : 176) : 96;
  const pillH = isThemedPie ? 20 : 22;
  const pillX = CX - pillW / 2;
  const pillY = isThemedPie ? Math.min(424, Math.max(y, CY + rOuter + 3)) : y;

  ctx.fillStyle = 'rgba(7, 12, 22, 0.68)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.stroke();

  let cursorX = showBat && showBal ? pillX + 11 : CX - 32;
  const midY = pillY + pillH / 2;

  if (showBat) {
    const bw = 22, bh = 11, bx = cursorX, by = midY - bh / 2;
    ctx.strokeStyle = batColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 2.5);
    ctx.stroke();
    ctx.fillStyle = batColor;
    ctx.fillRect(bx + bw, by + 3, 2, 5);
    const fillW = Math.max(2, Math.round(((bw - 4) * level) / 100));
    ctx.fillRect(bx + 2, by + 2, fillW, bh - 4);
    if (charging) {
      ctx.fillStyle = '#FACC15';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡', bx + bw / 2, midY + 0.5);
    }
    ctx.fillStyle = batColor;
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${level}%`, bx + bw + 5, midY + 0.5);
  }

  if (showBat && showBal) {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(CX - 2, pillY + 5);
    ctx.lineTo(CX - 2, pillY + pillH - 5);
    ctx.stroke();
    cursorX = CX + 7;
  }

  if (showBal) {
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = dsRaw ? colors.dsColor || '#38BDF8' : '#94A3B8';
    ctx.fillText(dsRaw ? `DS ${dsRaw}` : 'DS --', cursorX, midY + 0.5);
  }

  ctx.restore();
}

function drawPhysicalButtonHud(ctx, config, simState) {
  if (!config.status.showBtnHints) return;
  if (simState.btnAHeld) {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(CX, CY, 229, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(CX - 56, 48, 112, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⌥ RIGHT OPT HELD', CX, 58.5);
    ctx.restore();
  }

  if (simState.btnBFeedback) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(CX - 54, 48, 108, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#BAE6FD';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(simState.btnBFeedback, CX, 58.5);
    ctx.restore();
  }
}

function drawPowerHoldProgressRing(ctx, progress, isPoweringOn) {
  if (!progress || progress <= 0) return;
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Track ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(CX, CY, 223, 0, Math.PI * 2);
  ctx.stroke();

  // Active arc
  const col = isPoweringOn ? '#22C55E' : '#EF4444';
  ctx.strokeStyle = col;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(CX, CY, 223, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, progress));
  ctx.stroke();

  // Center prompt pill
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(CX - 68, CY - 18, 136, 36, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 12px "Inter", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isPoweringOn ? '长按开机中...' : '继续按住关机...', CX, CY);
  ctx.restore();
}

function drawThemeHoldProgressRing(ctx, progress, remainSec) {
  if (!progress || progress <= 0) return;
  const clamped = Math.max(0, Math.min(1, progress));
  ctx.save();

  // Outer track ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(CX, CY, 223, 0, Math.PI * 2);
  ctx.stroke();

  // Glowing cyan-gold circular progress arc at r = 223
  const arcGrad = ctx.createLinearGradient(CX - 223, CY - 223, CX + 223, CY + 223);
  arcGrad.addColorStop(0, '#38BDF8');
  arcGrad.addColorStop(0.55, '#6EE7B7');
  arcGrad.addColorStop(1, '#FACC15');
  ctx.strokeStyle = arcGrad;
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(56, 189, 248, 0.72)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(CX, CY, 223, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamped);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Compact top-center pill below top status bar
  const pillW = 152;
  const pillH = 22;
  const pillX = CX - pillW / 2;
  const pillY = 44;
  ctx.fillStyle = 'rgba(10, 14, 23, 0.92)';
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 11);
  ctx.fill();
  ctx.stroke();

  const secTxt = Number.isFinite(remainSec) ? Math.max(1, Math.ceil(remainSec)) : Math.max(1, Math.ceil((1 - clamped) * 3));
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 10.5px "Inter", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`长按切换主题 (${secTxt}s)`, CX, pillY + pillH / 2 + 0.5);
  ctx.restore();
}

function drawSwipeDownCurtain(ctx, progress) {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0) return;
  ctx.save();
  const h = Math.round(38 + p * 44);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(10, 14, 23, 0.94)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_SIZE, h);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(CX - 76, h - 1);
  ctx.lineTo(CX + 76, h - 1);
  ctx.stroke();

  ctx.fillStyle = p >= 0.85 ? '#6EE7B7' : '#E2E8F0';
  ctx.font = '700 11px "Inter", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p >= 0.85 ? '↓ 松手打开设置界面' : '↓ 继续下滑打开设置...', CX, Math.max(24, h - 18));
  ctx.restore();
}

function paintSettingsObsidianBg(ctx, x, y, w, h) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(x, y, w, h);
  const bg = ctx.createRadialGradient(CX, 172, 16, CX, 172, 224);
  bg.addColorStop(0, '#131C2E');
  bg.addColorStop(0.55, '#090D16');
  bg.addColorStop(1, '#000000');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
}

export function renderSettingsBase(ctx) {
  ctx.save();
  paintSettingsObsidianBg(ctx, 0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Header
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 16px "Inter", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('表盘设置', CX, 42);

  // Large frosted-glass Left ‹ (cx=68, cy=172, r=34) & Right › (cx=398, cy=172, r=34) buttons
  for (const [bx, dir] of [[68, -1], [398, 1]]) {
    ctx.save();
    ctx.fillStyle = '#182032';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(bx, 172, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - dir * 4, 162);
    ctx.lineTo(bx + dir * 6, 172);
    ctx.lineTo(bx - dir * 4, 182);
    ctx.stroke();
    ctx.restore();
  }

  // Bottom large full-pill buttons: 取消 (x=96..222, y=362..414) & 保存使用 (x=236..370, y=362..414)
  ctx.fillStyle = '#1B2335';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(96, 362, 126, 52, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 15px "Inter", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('取消', 159, 388);

  const saveGrad = ctx.createLinearGradient(236, 362, 370, 414);
  saveGrad.addColorStop(0, '#2563EB');
  saveGrad.addColorStop(1, '#3B82F6');
  ctx.save();
  ctx.shadowColor = 'rgba(37, 99, 235, 0.36)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = saveGrad;
  ctx.beginPath();
  ctx.roundRect(236, 362, 134, 52, 26);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(236, 362, 134, 52, 26);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 15px "Inter", "PingFang SC", sans-serif';
  ctx.fillText('保存使用', 303, 388);

  ctx.restore();
}

export function renderSettingsSkinCard(ctx, skinIndex, simState = {}) {
  const total = SKINS.length || 1;
  const idx = ((Number(skinIndex) || 0) % total + total) % total;
  const skin = SKINS[idx] || SKINS[0];
  const cardX = 118;
  const cardY = 62;
  const cardW = 230;
  const cardH = 236;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, cardW, cardH);
  ctx.clip();

  // Translate into watchface coords inside the card so radial bg aligns seamlessly
  ctx.translate(-cardX, -cardY);
  paintSettingsObsidianBg(ctx, cardX, cardY, cardW, cardH);

  // Pagination indicator row at watch y = 68
  const activeW = 16;
  const dotD = 4;
  const gap = 6;
  const rowW = (total - 1) * (dotD + gap) + activeW;
  let px = CX - rowW / 2;
  for (let i = 0; i < total; i++) {
    const isAct = i === idx;
    const w = isAct ? activeW : dotD;
    ctx.fillStyle = isAct ? '#38BDF8' : 'rgba(148, 163, 184, 0.34)';
    ctx.beginPath();
    ctx.roundRect(px, 66, w, 4.5, 2.25);
    ctx.fill();
    px += w + gap;
  }

  // Subtle ambient backlight behind circular preview
  const spot = ctx.createRadialGradient(CX, 172, 24, CX, 172, 108);
  spot.addColorStop(0, 'rgba(56, 189, 248, 0.20)');
  spot.addColorStop(1, 'rgba(10, 14, 23, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Large circular watchface preview (r=80, 160x160) centered at watch (233, 172)
  const prevR = 80;
  const prevCy = 172;
  ctx.save();
  ctx.beginPath();
  ctx.arc(CX, prevCy, prevR, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(CX - prevR, prevCy - prevR);
  const scale = (prevR * 2) / LOGICAL_SIZE;
  ctx.scale(scale, scale);
  renderWatchface(
    ctx,
    skin,
    {
      ...simState,
      powerState: 'on',
      themePickerOpen: false,
      themeHoldProgress: 0,
      pwrHoldProgress: 0,
      highlightSector: -1,
      hoverSector: -1,
    },
    { isThumbnail: true }
  );
  ctx.restore();

  // Crisp luminous glass bezel ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(CX, prevCy, prevR + 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Bold skin name + counter at watch y = 276
  const nameText = skin.name || skin.id;
  const countText = `  ${idx + 1}/${total}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = '800 17px "Inter", "PingFang SC", sans-serif';
  const nw = ctx.measureText(nameText).width;
  ctx.font = '600 12px "JetBrains Mono", "Inter", sans-serif';
  const cw = ctx.measureText(countText).width;
  const startX = CX - (nw + cw) / 2;

  ctx.font = '800 17px "Inter", "PingFang SC", sans-serif';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(nameText, startX, 276);

  ctx.font = '600 12px "JetBrains Mono", "Inter", sans-serif';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(countText, startX + nw, 277);

  ctx.restore();
}

function drawThemePickerOverlay(ctx, simState) {
  const total = SKINS.length || 1;
  const rawIdx = Number(simState.themePickerIndex) || 0;
  const idx = ((rawIdx % total) + total) % total;

  ctx.save();
  renderSettingsBase(ctx);

  ctx.save();
  ctx.translate(118, 62);
  renderSettingsSkinCard(ctx, idx, simState);
  ctx.restore();

  // Row 1 (y=290..322): Full-width Brightness Slider (360x32)
  // Row 2 (y=326..358): 3 Pills — 绿灯 / 波浪 / 关机 4档 (3 x 112x32)
  const rawBright = Math.max(30, Math.min(255, Number(simState.brightness) || 220));
  const brightRatio = (rawBright - 30) / (255 - 30);
  const brightPct = Math.round((rawBright / 255) * 100);
  const sx = 53;
  const sy = 290;
  const sw = 360;
  const sh = 32;
  const sr = 16;

  ctx.save();
  ctx.fillStyle = '#161E2E';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, sr);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(sx + 1, sy + 1, sw - 2, sh - 2, sr - 1);
  ctx.clip();

  const knobX = sx + sr + brightRatio * (sw - sr * 2);
  const fillW = Math.max(sr * 2, knobX - sx + 6);
  const bGrad = ctx.createLinearGradient(sx, sy, sx + sw, sy);
  bGrad.addColorStop(0, '#F59E0B');
  bGrad.addColorStop(1, '#FDE047');
  ctx.fillStyle = bGrad;
  ctx.fillRect(sx, sy, fillW, sh);
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, sr);
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 7;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(knobX, sy + sh / 2, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const sunX = sx + 16;
  const sunY = sy + sh / 2;
  const sunCol = brightRatio > 0.14 ? '#422006' : '#CBD5E1';
  ctx.fillStyle = sunCol;
  ctx.strokeStyle = sunCol;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 3.8, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(sunX + Math.cos(a) * 5.8, sunY + Math.sin(a) * 5.8);
    ctx.lineTo(sunX + Math.cos(a) * 7.8, sunY + Math.sin(a) * 7.8);
    ctx.stroke();
  }

  ctx.textBaseline = 'middle';
  ctx.font = '800 12px "JetBrains Mono", sans-serif';
  if (brightRatio > 0.65) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#422006';
    ctx.fillText(`${brightPct}%`, sx + 34, sy + sh / 2 + 0.5);
  } else {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(`${brightPct}%`, sx + sw - 12, sy + sh / 2 + 0.5);
  }
  ctx.restore();

  const ledOn = Boolean(simState.powerLed);
  const waveOn = simState.waveAnim !== false;
  const autoOffIdx = Math.max(0, Math.min(3, Number(simState.autoOffPreset ?? 2)));
  const autoOffLabels = ['关机 关', '关机 1h', '关机 2h', '关机 3h'];

  const drawRow2Pill = (px, active, activeBg, activeBorder, dotCol, textCol, label) => {
    const py = 326, pw = 112, ph = 32, pr = 16;
    ctx.save();
    ctx.fillStyle = active ? activeBg : '#161E2E';
    ctx.strokeStyle = active ? activeBorder : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, pr);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = active ? dotCol : '#475569';
    ctx.beginPath();
    ctx.arc(px + 18, py + ph / 2, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = active ? textCol : '#94A3B8';
    ctx.font = '700 12.5px "Inter", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, px + 28, py + ph / 2 + 0.5);
    ctx.restore();
  };

  drawRow2Pill(57,  ledOn,          '#10281E', '#22C55E', '#22C55E', '#4ADE80', ledOn ? '绿灯 开' : '绿灯 关');
  drawRow2Pill(177, waveOn,         '#0C2233', '#38BDF8', '#38BDF8', '#7DD3FC', waveOn ? '波浪 开' : '波浪 关');
  drawRow2Pill(297, autoOffIdx > 0, '#261C0C', '#F59E0B', '#F59E0B', '#FCD34D', autoOffLabels[autoOffIdx]);

  ctx.restore();
}

export function renderWatchface(ctx, config, simState = {}, options = {}) {
  const { showSafeGuide = false } = simState;
  const { isThumbnail = false } = options;
  const powerState = isThumbnail ? 'on' : simState.powerState || 'on';
  const pwrHoldProgress = isThumbnail ? 0 : simState.pwrHoldProgress || 0;

  ctx.save();
  ctx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // Outer circular AMOLED screen clip
  ctx.save();
  ctx.beginPath();
  ctx.arc(CX, CY, CX, 0, Math.PI * 2);
  ctx.clip();

  if (powerState === 'off' || powerState === 'sleep') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
    if (pwrHoldProgress > 0) {
      drawPowerHoldProgressRing(ctx, pwrHoldProgress, powerState === 'off');
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  if (powerState === 'booting') {
    ctx.fillStyle = '#05070B';
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(CX, CY, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 18px "JetBrains Mono", sans-serif';
    ctx.fillText('StopWatchHID', CX, CY - 8);
    ctx.fillStyle = '#4ADE80';
    ctx.font = '600 11px "Inter", "PingFang SC", sans-serif';
    ctx.fillText('开机自检震动 ×2', CX, CY + 16);
    ctx.restore();
    ctx.restore();
    return;
  }

  const themePickerOpen = !isThumbnail && Boolean(simState.themePickerOpen);
  const swipeDownProgress = !isThumbnail && !themePickerOpen ? Number(simState.swipeDownProgress) || 0 : 0;

  if (themePickerOpen) {
    drawThemePickerOverlay(ctx, simState);
  } else {
    const mode = config.layoutMode || 'pie';
    if (mode === 'themed_pie') {
      drawThemedPieBackdrop(ctx, config);
      drawThemedPieSectors(ctx, config, simState);
      drawDialTicks(ctx, config);
    } else if (mode === 'scenic' || mode === 'seamless') {
      drawScenicBackground(ctx, config);
      drawDialTicks(ctx, config);
      drawSeamlessActionPads(ctx, config, simState);
    } else {
      ctx.fillStyle = config.colors.bg || '#000000';
      ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
      drawDialTicks(ctx, config);
      drawClassicPieSectors(ctx, config, simState);
    }

    drawCenterHub(ctx, config, simState);
    drawTopBleStatus(ctx, config, simState);
    drawBatteryAndBalance(ctx, config, simState);

    if (!isThumbnail) {
      drawPhysicalButtonHud(ctx, config, simState);
    }

    if (config.status.showClippedBleOriginal && !showSafeGuide) {
      ctx.fillStyle = '#00FF00';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('BLE KB OK', 2, 2);
    }

    if (swipeDownProgress > 0) {
      drawSwipeDownCurtain(ctx, swipeDownProgress);
    }
  }

  const brightness = typeof simState.brightness === 'number' ? simState.brightness : 220;
  if (brightness < 245 && !isThumbnail) {
    const dimAlpha = Math.max(0, Math.min(0.72, (255 - brightness) / 300));
    ctx.fillStyle = `rgba(0, 0, 0, ${dimAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);
  }

  if (pwrHoldProgress > 0) {
    drawPowerHoldProgressRing(ctx, pwrHoldProgress, false);
  }

  ctx.restore(); // end circular clip

  if (showSafeGuide && !isThumbnail) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(CX, CY, 232, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(CX, CY, 214, 0, Math.PI * 2);
    ctx.stroke();

    if (config.status.showClippedBleOriginal) {
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
      ctx.fillRect(0, 0, 82, 20);
      ctx.fillStyle = '#00FF00';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('BLE KB OK', 2, 2);
      ctx.fillStyle = '#FDA4AF';
      ctx.font = '600 10px "Inter", sans-serif';
      ctx.fillText('↖ 原版(2,2)被圆形屏幕裁掉', 4, 24);
    }
    ctx.restore();
  }

  ctx.restore();
}

export function getSectorAction(config, sectorIndex) {
  const sec = config?.sectors?.[sectorIndex];
  if (!sec) return getHidAction('cmd_c');
  return getHidAction(sec.actionId);
}
