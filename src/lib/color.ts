import type { Track } from "./types";
import { hueOf } from "./format";

export type RGB = [number, number, number];
const cache = new Map<string, RGB[]>();

function hsv2rgb(h: number, s: number, v: number): RGB {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
}

export function fallbackPalette(seed: string): RGB[] {
  const h = hueOf(seed);
  return [hsv2rgb(h, 0.75, 0.9), hsv2rgb((h + 40) % 360, 0.7, 0.85), hsv2rgb((h + 200) % 360, 0.65, 0.7)];
}

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("img"));
    img.src = url;
  });
}

export function artUrl(t: Pick<Track, "id" | "art">, px: number): string {
  if (t.art) {
    const s = px <= 120 ? 120 : px <= 240 ? 240 : px <= 480 ? 480 : 800;
    return `${t.art}=w${s}-h${s}-l90-rw`;
  }
  return `https://i.ytimg.com/vi/${t.id}/mqdefault.jpg`;
}

/** Dominant vivid colours of the artwork (3 distinct hues) */
export async function paletteFor(t: Track): Promise<RGB[]> {
  const url = artUrl(t, 120);
  const hit = cache.get(url);
  if (hit) return hit;
  try {
    const img = await load(url);
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    // centre-crop to square so letterboxed thumbnails don't pollute the result
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 32, 32);
    const d = ctx.getImageData(0, 0, 32, 32).data;
    const bins = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
    let avg: RGB = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
      avg = [avg[0] + r, avg[1] + g, avg[2] + b];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const v = mx, s = mx === 0 ? 0 : (mx - mn) / mx;
      if (s < 0.2 || v < 0.22) continue;
      let h = 0;
      const df = mx - mn;
      if (df) {
        if (mx === r) h = ((g - b) / df) % 6;
        else if (mx === g) h = (b - r) / df + 2;
        else h = (r - g) / df + 4;
      }
      h = (h * 60 + 360) % 360;
      const bin = bins[Math.floor(h / 15) % 24];
      const w = s * s * v;
      bin.w += w;
      bin.r += r * w;
      bin.g += g * w;
      bin.b += b * w;
    }
    const ranked = bins.map((b, i) => ({ ...b, i })).filter((b) => b.w > 0.05).sort((a, b) => b.w - a.w);
    const toRGB = (b: { w: number; r: number; g: number; b: number }): RGB => {
      const r = b.r / b.w, g = b.g / b.w, bl = b.b / b.w;
      const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
      let h = 0;
      const df = mx - mn;
      if (df) {
        if (mx === r) h = ((g - bl) / df) % 6;
        else if (mx === g) h = (bl - r) / df + 2;
        else h = (r - g) / df + 4;
      }
      h = (h * 60 + 360) % 360;
      const s = Math.min(0.95, Math.max(0.55, mx ? df / mx : 0));
      return hsv2rgb(h, s, Math.min(0.95, Math.max(0.6, mx)));
    };
    let pal: RGB[];
    if (!ranked.length) {
      // monochrome artwork: use brightness to pick a neutral-cool tint
      const n = d.length / 4;
      const lum = (avg[0] + avg[1] + avg[2]) / 3 / n;
      pal = [hsv2rgb(215, 0.12, 0.35 + lum * 0.5), hsv2rgb(30, 0.12, 0.3 + lum * 0.4), hsv2rgb(260, 0.1, 0.25 + lum * 0.4)];
    } else {
      const first = ranked[0];
      const dist = (a: number, b: number) => Math.min(Math.abs(a - b), 24 - Math.abs(a - b));
      const second = ranked.find((b) => dist(b.i, first.i) >= 3);
      const third = ranked.find((b) => b !== second && dist(b.i, first.i) >= 2 && (!second || dist(b.i, second.i) >= 3));
      const c1 = toRGB(first);
      const fb = (shift: number): RGB => {
        const hh = (first.i * 15 + shift + 360) % 360;
        return hsv2rgb(hh, 0.7, 0.8);
      };
      pal = [c1, second ? toRGB(second) : fb(35), third ? toRGB(third) : fb(-40)];
    }
    cache.set(url, pal);
    if (cache.size > 80) cache.delete(cache.keys().next().value as string);
    return pal;
  } catch {
    return fallbackPalette(t.id);
  }
}

export function applyPalette(p: RGB[] | null) {
  const root = document.documentElement.style;
  if (!p) {
    root.removeProperty("--c1");
    root.removeProperty("--c2");
    root.removeProperty("--c3");
    return;
  }
  p.forEach((c, i) => root.setProperty(`--c${i + 1}`, `rgb(${c[0]} ${c[1]} ${c[2]})`));
}
