/* Recolouring the hero's hair, robe and cape through a colour mask (tools/art-gen/hero_masks.py: a grey picture the
   size of the art, 85 = hair, 170 = clothes, 255 = cape, 0 = keep). Pure pixel maths on RGBA arrays, no Phaser, so it
   is unit-tested (tests/unit/hero-colors.test.ts); ui/pixel.ts runs it on the still and the frame sheet.

   A part keeps its shading: every pixel takes the swatch's hue, its saturation scaled by how saturated it was against
   the part's average, and its lightness moved by how far it was from the part's average lightness. So a light strand
   stays lighter than the swatch and a shadow darker, and black, white and silver work as well as bright colours.

   Example:
     const st = partStats(stillPx, stillMask);          // once per look, from the still
     recolor(sheetPx, sheetMask, st, ['#e8c25a', '', '']); // golden hair, own robe and cape */

/** the mask label of a mask pixel's grey value: 0 keep, 1 hair, 2 clothes, 3 cape */
export const maskLabel = (v: number) => Math.round(v / 85);

/** RGB 0-255 -> [hue 0-1, saturation 0-1, lightness 0-1] */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

/** [hue, saturation, lightness] 0-1 -> RGB 0-255 */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (!s) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const ch = (t: number) => {
    t = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    return Math.round(v * 255);
  };
  return [ch(h + 1 / 3), ch(h), ch(h - 1 / 3)];
}

/** a part's average saturation and lightness on the art */
export interface PartStats { s: number; l: number; n: number }

/** the average saturation and lightness of each part (index = mask label 1-3; index 0 unused) */
export function partStats(px: ArrayLike<number>, mask: ArrayLike<number>): PartStats[] {
  const sum = [0, 1, 2, 3].map(() => ({ s: 0, l: 0, n: 0 }));
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const k = maskLabel(mask[i]);
    if (!k) continue;
    const [, s, l] = rgbToHsl(px[i], px[i + 1], px[i + 2]);
    sum[k].s += s; sum[k].l += l; sum[k].n++;
  }
  return sum.map(t => (t.n ? { s: t.s / t.n, l: t.l / t.n, n: t.n } : { s: 0, l: 0.5, n: 0 }));
}

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** recolour `px` in place: targets = the [hair, clothes, cape] swatch colours ('#rrggbb', or '' to keep that part) */
export function recolor(px: Uint8ClampedArray | number[], mask: ArrayLike<number>, stats: PartStats[], targets: string[]) {
  const to = [null, ...targets.map(t => (t ? rgbToHsl(...hex(t)) : null))];
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const k = maskLabel(mask[i]), t = to[k];
    if (!k || !t) continue;
    const [, s, l] = rgbToHsl(px[i], px[i + 1], px[i + 2]), st = stats[k];
    const ns = clamp(st.s ? t[1] * (s / st.s) : t[1], 0, 1);
    const nl = clamp(t[2] + (l - st.l), 0.03, 0.97);
    const [r, g, b] = hslToRgb(t[0], ns, nl);
    px[i] = r; px[i + 1] = g; px[i + 2] = b;
  }
}
