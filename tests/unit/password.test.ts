/* Password login (online-server-spec §1.2): the shared rules, the stored hash, and the mock backend. */
import { describe, it, expect } from 'vitest';
import { passwordProblem, PASSWORD_MAX_FAILS, PASSWORD_LOCK_MS } from '../../src/core/api/password';
import { hashPassword, checkPassword } from '../../server/routes/auth';
import { createMockApi, memoryKV } from '../../src/core/api/mock';
import { PasswordError } from '../../src/core/api/api';

describe('password rules', () => {
  it('accepts 6 to 20 characters of any kind', () => {
    expect(passwordProblem('abc123')).toBeNull();
    expect(passwordProblem('小勇者的密码')).toBeNull();
    expect(passwordProblem('a'.repeat(20))).toBeNull();
  });
  it('refuses too short, too long and all spaces', () => {
    expect(passwordProblem('abc12')).toBe('密码要 6–20 位');
    expect(passwordProblem('a'.repeat(21))).toBe('密码要 6–20 位');
    expect(passwordProblem('      ')).toBe('密码不能全是空格');
  });
  it('counts an emoji as one character', () => {
    expect(passwordProblem('🐉🐉🐉🐉🐉')).toBe('密码要 6–20 位');
    expect(passwordProblem('🐉🐉🐉🐉🐉🐉')).toBeNull();
  });
});

describe('stored password hash', () => {
  it('keeps no plain password and checks the right one only', async () => {
    const stored = await hashPassword('secret12');
    expect(stored).not.toContain('secret12');
    expect(stored.startsWith('scrypt$')).toBe(true);
    expect(await checkPassword('secret12', stored)).toBe(true);
    expect(await checkPassword('secret13', stored)).toBe(false);
  });
  it('salts every hash, so the same password stores differently', async () => {
    expect(await hashPassword('secret12')).not.toBe(await hashPassword('secret12'));
  });
  it('refuses a damaged stored value', async () => {
    expect(await checkPassword('secret12', 'nonsense')).toBe(false);
  });
});

describe('mock backend password login', () => {
  const phone = '13800000001';
  const make = () => { let now = 1_000_000; let token: string | null = null;
    const api = createMockApi({ kv: memoryKV(), now: () => now, latency: [0, 0], trialDays: 7, getToken: () => token });
    return { api, setToken: (t: string) => { token = t; }, tick: (ms: number) => { now += ms; } }; };
  const codeLogin = async (m: ReturnType<typeof make>) => { const { devCode } = await m.api.sendCode(phone); const s = await m.api.login(phone, devCode!); m.setToken(s.token); return s; };

  it('says no_password until a password is set, then logs in with it', async () => {
    const m = make();
    await expect(m.api.passwordLogin(phone, 'secret12')).rejects.toMatchObject({ code: 'no_password' });
    expect((await codeLogin(m)).hasPassword).toBe(false);
    await m.api.setPassword('secret12');
    expect((await m.api.resume()).hasPassword).toBe(true);
    const s = await m.api.passwordLogin(phone, 'secret12');
    expect(s.hasPassword).toBe(true);
  });
  it('refuses a weak password', async () => {
    const m = make(); await codeLogin(m);
    await expect(m.api.setPassword('123')).rejects.toBeInstanceOf(PasswordError);
  });
  it('counts down wrong tries, then locks for the lock time', async () => {
    const m = make(); await codeLogin(m); await m.api.setPassword('secret12');
    await expect(m.api.passwordLogin(phone, 'wrong1')).rejects.toMatchObject({ code: 'bad_password', triesLeft: PASSWORD_MAX_FAILS - 1 });
    for (let i = 2; i < PASSWORD_MAX_FAILS; i++) await m.api.passwordLogin(phone, 'wrong1').catch(() => null);
    await expect(m.api.passwordLogin(phone, 'wrong1')).rejects.toMatchObject({ code: 'locked' });
    await expect(m.api.passwordLogin(phone, 'secret12')).rejects.toMatchObject({ code: 'locked' });
    m.tick(PASSWORD_LOCK_MS);
    expect((await m.api.passwordLogin(phone, 'secret12')).userId).toBeTruthy();
  });
});
