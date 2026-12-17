/* Admin sign-in (stage B; design §5.1, reply-01 §4–§5): its own accounts and sessions, never a player's token. The
   admin API answers only from allowed addresses (LAN / Tailscale by default); passwords are scrypt like the players';
   failed logins are counted by user name and by address; the token is stored only as its hash. */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from '../routes/auth';
import type { Store } from '../store/types';
import type { AdminRole, AdminRow } from './db';

/** tuning: session length, failed logins allowed in the window, the window, the shortest password */
export const ADMIN_AUTH = { sessionHours: 12, userFails: 5, ipFails: 20, failWindowMs: 15 * 60_000, minPassword: 12 };
/** where the admin API answers by default: this machine, private LANs, Tailscale (100.64.0.0/10) */
export const DEFAULT_ADMIN_NETS = ['127.0.0.0/8', '::1/128', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10', 'fc00::/7', 'fe80::/10'];

export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const newAdminToken = () => randomBytes(32).toString('base64url');

/** an address as bytes (IPv4 → 4, IPv6 → 16; IPv4-mapped IPv6 → its IPv4), or null */
export function ipBytes(ip: string): number[] | null {
  let s = ip.trim();
  if (s.startsWith('[') && s.endsWith(']')) s = s.slice(1, -1);
  const pct = s.indexOf('%'); if (pct >= 0) s = s.slice(0, pct);
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(s); if (mapped) s = mapped[1];
  if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) {
    const b = s.split('.').map(Number);
    return b.every(x => x >= 0 && x <= 255) ? b : null;
  }
  if (!s.includes(':')) return null;
  const [head, tail = ''] = s.split('::');
  if (s.split('::').length > 2) return null;
  const h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  const fill = s.includes('::') ? 8 - h.length - t.length : 0;
  const groups = [...h, ...Array(Math.max(0, fill)).fill('0'), ...t];
  if (groups.length !== 8 || groups.some(g => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.flatMap(g => { const n = parseInt(g, 16); return [n >> 8, n & 255]; });
}
/** is `ip` inside one of the `nets` (CIDR, or a bare address)
    @example ipAllowed('100.101.1.2', ['100.64.0.0/10']) === true */
export function ipAllowed(ip: string, nets: readonly string[]): boolean {
  const a = ipBytes(ip);
  if (!a) return false;
  return nets.some(net => {
    const [base, bitsRaw] = net.split('/'), b = ipBytes(base);
    if (!b || b.length !== a.length) return false;
    const bits = bitsRaw === undefined ? a.length * 8 : Number(bitsRaw);
    for (let i = 0; i < bits; i++) {
      const byte = i >> 3, mask = 0x80 >> (i & 7);
      if ((a[byte] & mask) !== (b[byte] & mask)) return false;
    }
    return true;
  });
}

/** why a new admin password is not good enough, or null */
export function adminPasswordProblem(pw: unknown): string | null {
  if (typeof pw !== 'string') return 'password_required';
  if (pw.length < ADMIN_AUTH.minPassword) return 'password_too_short';
  if (pw.length > 200) return 'password_too_long';
  return null;
}

/** make an admin account (the CLI; there is no sign-up over the API) */
export async function createAdminAccount(store: Store, username: string, password: string, role: AdminRole, now: number): Promise<AdminRow> {
  if (!/^[a-z][a-z0-9_.-]{2,31}$/i.test(username)) throw new Error('user name: 3–32 letters, digits, _ . -, starting with a letter');
  const problem = adminPasswordProblem(password);
  if (problem) throw new Error(problem === 'password_too_short' ? `password: at least ${ADMIN_AUTH.minPassword} characters` : problem);
  if (store.admin().adminByName(username)) throw new Error('that admin already exists');
  store.admin().createAdmin({ id: `a_${randomUUID().replace(/-/g, '')}`, username, passwordHash: await hashPassword(password), role, createdAt: now });
  return store.admin().adminByName(username)!;
}

/** mask a phone for lists: 138****5678 */
export const maskPhone = (phone: string) => phone.length >= 7 ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : '****';
