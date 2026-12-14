import * as T from 'three';
import { randomSource } from './data';

export type Pool = { x: number; z: number; radius: number; warm?: boolean };
export type Stamp = { x: number; z: number; w: number; d: number; angle?: number };

export const GROUND_WIDTH = 144;
export const GROUND_DEPTH = 132;
export const GROUND_Z = -4;

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d')!;
}

function texture(ctx: CanvasRenderingContext2D, pixels = true) {
  const tex = new T.CanvasTexture(ctx.canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.magFilter = pixels ? T.NearestFilter : T.LinearFilter;
  tex.minFilter = pixels ? T.NearestMipmapLinearFilter : T.LinearMipmapLinearFilter;
  return tex;
}

export function courtyardGround(pools: Pool[], stamps: Stamp[]) {
  const ctx = surface(1024, 1024);
  const rand = randomSource(173507);
  const points = (x: number, z: number) => [((x / GROUND_WIDTH) + 0.5) * 1024, (((z - GROUND_Z) / GROUND_DEPTH) + 0.5) * 1024] as const;
  const scale = 1024 / GROUND_WIDTH;
  ctx.fillStyle = '#485468';
  ctx.fillRect(0, 0, 1024, 1024);

  for (let i = 0; i < 106000; i++) {
    const x = (rand() * 1024) | 0;
    const y = (rand() * 1024) | 0;
    const width = 1 + ((rand() * 5) | 0);
    ctx.fillStyle = rand() > 0.46 ? `rgba(173,196,229,${0.025 + rand() * 0.16})` : `rgba(13,21,39,${0.03 + rand() * 0.26})`;
    ctx.fillRect(x, y, width, 1 + ((rand() * 3) | 0));
  }

  const road = [[1, 61], [2, 37], [-0.4, 19], [2.7, 9], [4.8, -6], [3.1, -24], [1.55, -44]];
  const cross = [[-41, 16], [-27, 13], [-16, 11], [-5, 13], [9, 15], [24, 17], [46, 13]];
  const far = [[-38, -31], [-24, -31], [-14, -27], [0, -28], [20, -29], [40, -28]];
  const path = (line: number[][], offset: number) => {
    const coords = line.map(([x, z]) => points(x + offset, z));
    ctx.beginPath();
    ctx.moveTo(...coords[0]);
    for (let i = 1; i < coords.length - 1; i++) {
      const [x, y] = coords[i];
      ctx.quadraticCurveTo(x, y, (x + coords[i + 1][0]) / 2, (y + coords[i + 1][1]) / 2);
    }
    ctx.lineTo(...coords[coords.length - 1]);
  };

  ctx.lineCap = 'round';
  for (const line of [road, cross, far]) {
    path(line, 0);
    ctx.strokeStyle = '#b5c0da21';
    ctx.lineWidth = line === road ? 68 : 53;
    ctx.stroke();
    ctx.strokeStyle = '#19223362';
    ctx.lineWidth = line === road ? 57 : 42;
    ctx.stroke();
    ctx.strokeStyle = '#11182776';
    ctx.lineWidth = 6.5;
    for (const offset of [-1.14, 1.24]) {
      path(line, offset);
      ctx.stroke();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#b9c4df';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3, 5, 7]);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      ctx.strokeStyle = '#11182776';
      ctx.lineWidth = 6.5;
    }
  }

  for (let i = 0; i < 3350; i++) {
    ctx.fillStyle = rand() > 0.6 ? '#161e314a' : '#a0b4d843';
    const x = rand() * 1024;
    const y = rand() * 1024;
    ctx.fillRect(x | 0, y | 0, (rand() * 5 + 1) | 0, (rand() * 2 + 1) | 0);
  }

  for (const pool of pools) {
    const [x, y] = points(pool.x, pool.z);
    const radius = pool.radius * scale;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, pool.warm ? '#eaaa687d' : '#b6caff75');
    glow.addColorStop(0.35, pool.warm ? '#d68a574d' : '#a5b7ed45');
    glow.addColorStop(0.66, pool.warm ? '#b6764320' : '#8da7d321');
    glow.addColorStop(1, '#00000000');
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  for (const { x, z, w, d, angle = 0 } of stamps) {
    const [u, v] = points(x, z);
    ctx.save();
    ctx.translate(u, v);
    ctx.rotate(-angle);
    ctx.scale(w, d);
    const shadow = ctx.createRadialGradient(0.8, 0.6, 0, 0.8, 0.6, scale * 0.75);
    shadow.addColorStop(0, '#080b13d6');
    shadow.addColorStop(0.52, '#1116228a');
    shadow.addColorStop(1, '#10132100');
    ctx.fillStyle = shadow;
    ctx.fillRect(-scale, -scale, scale * 2, scale * 2);
    ctx.restore();
  }
  return texture(ctx);
}

export function facade(width: number, floors: number, seed: number, quiet = false) {
  const columns = Math.max(2, Math.round(width / 3.45));
  const unitW = 32;
  const unitH = 30;
  const ctx = surface(columns * unitW, floors * unitH + 15);
  const { width: w, height: h } = ctx.canvas;
  const rand = randomSource(seed);
  ctx.fillStyle = '#484f61';
  ctx.fillRect(0, 0, w, h);
  const balcony = new Set<number>();

  for (let col = 0; col < columns; col++) {
    if (col % 4 === 2 || col % 7 === 4) balcony.add(col);
    for (let row = 0; row < floors; row++) {
      const u = col * unitW;
      const v = h - 9 - (row + 1) * unitH;
      const light = (61 + rand() * 18) | 0;
      ctx.fillStyle = `rgb(${light - 1},${light + 5},${light + 20})`;
      ctx.fillRect(u + 1, v + 1, unitW - 1, unitH - 1);
      ctx.fillStyle = '#9ba1b42e';
      ctx.fillRect(u + 1, v + 1, unitW - 1, 1);
      ctx.fillStyle = '#13162159';
      ctx.fillRect(u, v, unitW, 1);
      ctx.fillRect(u, v, 1, unitH);

      for (let speck = 0; speck < 115; speck++) {
        const px = (rand() * unitW) | 0;
        const py = (rand() * unitH) | 0;
        ctx.fillStyle = rand() > 0.52 ? '#afbac520' : '#15182531';
        ctx.fillRect(u + px, v + py, 1 + ((rand() * 3) | 0), 1 + ((rand() * 3) | 0));
      }

      if (quiet && col % 3 === 0) continue;
      const isBalcony = !quiet && balcony.has(col) && row > 0;
      const lit = rand() < (quiet ? 0.05 : 0.115);
      const x = u + (isBalcony ? 6 : 8);
      const y = v + 7;
      const ww = isBalcony ? 21 : 16;
      const wh = isBalcony ? 17 : 14;

      ctx.fillStyle = '#232837';
      ctx.fillRect(x - 2, y - 2, ww + 4, wh + 5);
      ctx.fillStyle = lit ? '#74645e' : '#667085';
      ctx.fillRect(x - 1, y - 1, ww + 2, wh + 2);
      ctx.fillStyle = lit ? (rand() > 0.55 ? '#bb885b' : '#a76a48') : '#182233';
      ctx.fillRect(x, y, ww, wh);
      ctx.fillStyle = lit ? '#c49463' : '#344358';
      ctx.fillRect(x + 1, y + 2, ww - 2, 3);
      ctx.fillStyle = lit ? '#734f42' : '#111a28';
      ctx.fillRect(x + (ww * 0.39 | 0), y, 1, wh);
      ctx.fillRect(x, y + 5, ww, 1);
      if (isBalcony) ctx.fillRect(x + ww - 6, y, 1, wh);
      ctx.fillStyle = lit ? '#dfaa725d' : '#76839735';
      ctx.fillRect(x + 2, y + 1, 2, wh - 2);
      ctx.fillRect(x + ww - 4, y + 2, 3, wh - 4);
      ctx.fillStyle = '#141a2950';
      ctx.fillRect(x + 1, y + wh + 3, ww + 1, (3 + rand() * 6) | 0);
    }
  }

  ctx.fillStyle = '#2e3648';
  ctx.fillRect(0, h - 9, w, 9);
  ctx.fillStyle = '#7884997d';
  ctx.fillRect(0, h - 10, w, 2);
  ctx.fillStyle = '#8794ad';
  ctx.fillRect(0, 0, w, 2);
  return { texture: texture(ctx), balcony, columns };
}

export function facadeAtlas(base: T.BoxGeometry, front: T.CanvasTexture, side: T.CanvasTexture) {
  const a = front.image as HTMLCanvasElement;
  const b = side.image as HTMLCanvasElement;
  const ctx = surface(a.width + b.width + 10, a.height + 26);
  ctx.fillStyle = '#465269';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(a, 2, 2);
  ctx.drawImage(b, a.width + 6, 2);
  ctx.fillStyle = '#131b313b';
  ctx.fillRect(a.width + 6, 2, b.width, b.height);
  ctx.fillStyle = '#505a72';
  ctx.fillRect(2, a.height + 5, 22, 19);
  const geometry = base.clone();
  geometry.clearGroups();
  const uv = geometry.getAttribute('uv');

  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4);
    const [x, y, w, h] = face < 2 ? [a.width + 6, 2, b.width, b.height] : face < 4 ? [2, a.height + 5, 22, 19] : [2, 2, a.width, a.height];
    uv.setXY(i, (x + 0.5 + uv.getX(i) * (w - 1)) / ctx.canvas.width, 1 - (y + 0.5 + (1 - uv.getY(i)) * (h - 1)) / ctx.canvas.height);
  }
  front.dispose();
  side.dispose();
  return { geometry, map: texture(ctx) };
}

export function concrete(seed: number, indoor = false) {
  const ctx = surface(128, 128);
  const rand = randomSource(seed);
  ctx.fillStyle = indoor ? '#88756c' : '#596378';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4400; i++) {
    const x = (rand() * 128) | 0;
    const y = (rand() * 128) | 0;
    ctx.fillStyle = rand() > 0.5 ? '#d8c9af23' : '#14101d36';
    ctx.fillRect(x, y, (1 + rand() * 4) | 0, (1 + rand() * 3) | 0);
  }
  const tex = texture(ctx);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}

export function foyerTiles() {
  const ctx = surface(256, 256);
  const rand = randomSource(8949);
  ctx.fillStyle = '#39303b';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const l = 63 + (rand() * 19 | 0);
      ctx.fillStyle = `rgb(${l + 22},${l + 7},${l})`;
      ctx.fillRect(col * 32 + 1, row * 32 + 1, 31, 31);
      ctx.fillStyle = '#ad8a6a4f';
      ctx.fillRect(col * 32 + 1, row * 32 + 1, 31, 1);
    }
  }
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = rand() < 0.4 ? '#ebc39b37' : '#26243140';
    ctx.fillRect((rand() * 256) | 0, (rand() * 256) | 0, 2, 1);
  }
  const tex = texture(ctx);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(2.2, 2.5);
  return tex;
}

export function sign(text: string, subtitle?: string) {
  const ctx = surface(128, subtitle ? 88 : 48);
  ctx.fillStyle = '#252a3a';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.strokeStyle = '#9295ab';
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, 122, ctx.canvas.height - 6);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d9dbea';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(text, 64, subtitle ? 66 : 34);
  if (subtitle) {
    ctx.fillStyle = '#b1b7cb';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(subtitle, 64, 24);
  }
  return texture(ctx);
}

export function glowTexture() {
  const ctx = surface(64, 64);
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#ffffffff');
  gradient.addColorStop(0.12, '#ffffffad');
  gradient.addColorStop(0.33, '#ffffff53');
  gradient.addColorStop(0.68, '#ffffff13');
  gradient.addColorStop(1, '#ffffff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return texture(ctx, false);
}

export function nightSky() {
  const ctx = surface(384, 192);
  const image = ctx.createImageData(384, 192);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const smooth = (n: number) => { const t = Math.max(0, Math.min(1, n)); return t * t * (3 - 2 * t); };
  const rand = randomSource(712563);
  for (let y = 0; y < 192; y++) {
    const elevation = Math.cos(y * Math.PI / 192);
    const rise = smooth((elevation + 0.01) / 0.65);
    const horizon = smooth((elevation + 0.16) / 0.3);
    for (let x = 0; x < 384; x++) {
      const phi = x * Math.PI / 192;
      const cloud = Math.sin(phi * 5 + elevation * 9 + Math.cos(phi * 8) * 0.42) * Math.cos(phi * 2 - elevation * 16) + Math.sin(phi * 11 + elevation * 37) * 0.31;
      const lift = Math.max(0, cloud + 0.2) * 13.5 * smooth(elevation / 0.32) * (1 - smooth((elevation - 0.34) / 0.5));
      const grain = (rand() - 0.5) * 3.5;
      const i = (y * 384 + x) * 4;
      image.data[i] = mix(41, mix(53, 19, rise), horizon) + lift + grain;
      image.data[i + 1] = mix(51, mix(62, 27, rise), horizon) + lift + grain;
      image.data[i + 2] = mix(77, mix(87, 48, rise), horizon) + lift * 1.22 + grain;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const tex = texture(ctx, false);
  tex.wrapS = T.RepeatWrapping;
  return tex;
}