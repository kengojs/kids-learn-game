/* Password login rules (online-server-spec §1.2, GDD §14 登录), shared by the client (to tell the child early) and the
   server (which decides). A password is optional: an account is always made with phone + SMS code, and a password set
   later on the hero page lets the next login use phone + password. Forgotten passwords: log in with a code, set a new one. */

/** shortest and longest password, counted in characters (an emoji or a Chinese character is one) */
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 20;
/** wrong passwords in a row before the account's password login is locked, and for how long */
export const PASSWORD_MAX_FAILS = 5;
export const PASSWORD_LOCK_MS = 15 * 60_000;

/** why `pw` cannot be a password, in Chinese for the child, or null when it is fine. Any characters are allowed.
    Example: passwordProblem('abc') → '密码要 6–20 位' */
export function passwordProblem(pw: string): string | null {
  const n = [...pw].length;
  if (n < PASSWORD_MIN || n > PASSWORD_MAX) return `密码要 ${PASSWORD_MIN}–${PASSWORD_MAX} 位`;
  if (!pw.trim()) return '密码不能全是空格';
  return null;
}
