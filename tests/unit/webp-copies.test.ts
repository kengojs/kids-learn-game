/* The game downloads the lossless WebP copy of every character and outfit picture (src/ui/art-url.ts), and the web
   build leaves the PNGs out. So every PNG there needs an up-to-date copy: run python tools/art-gen/to_webp.py after
   exporting art. */
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { webpCopy } from '../../src/ui/art-url';

const FOLDERS = ['assets/chars', 'assets/looks'];
const files = (dir: string, ext: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? files(join(dir, e.name), ext) : e.name.endsWith(ext) ? [join(dir, e.name).replace(/\\/g, '/')] : []);
const pngs = FOLDERS.flatMap(f => files('public/' + f, '.png'));
const manifest = JSON.parse(readFileSync('tools/art-gen/webp-manifest.json', 'utf8')) as Record<string, string>;
const FIX = ' (run: python tools/art-gen/to_webp.py)';

describe('WebP copies of the character art', () => {
  it('there are pictures to check', () => {
    expect(pngs.length).toBeGreaterThan(500);
  });

  it('every PNG has its WebP copy', () => {
    const missing = pngs.filter(p => !existsSync(webpCopy(p)));
    expect(missing, 'no WebP copy' + FIX).toEqual([]);
  });

  it('every copy was made from the PNG as it is now', () => {
    const stale = pngs.filter(p => manifest[p.slice('public/'.length)] !== createHash('sha1').update(readFileSync(p)).digest('hex'));
    expect(stale, 'PNG changed after its WebP copy was made' + FIX).toEqual([]);
  });

  it('no copy is left without its PNG', () => {
    const orphans = FOLDERS.flatMap(f => files('public/' + f, '.webp')).filter(w => !existsSync(w.replace(/\.webp$/, '.png')));
    expect(orphans, 'WebP without PNG' + FIX).toEqual([]);
  });

  it('webpCopy only swaps the extension', () => {
    expect(webpCopy('assets/chars/anim/fox.png')).toBe('assets/chars/anim/fox.webp');
    expect(webpCopy('assets/looks/set_02_sword.png')).toBe('assets/looks/set_02_sword.webp');
  });
});
