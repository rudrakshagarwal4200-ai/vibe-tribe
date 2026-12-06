export const ACCOUNT_USERNAME_MIN = 3;
export const ACCOUNT_USERNAME_MAX = 40;

export function normalizeAccountUsername(value: unknown): string | undefined {
  if (typeof value !== 'string') return;
  const name = value.normalize('NFKC').trim().replace(/ +/g, ' ').toLowerCase();
  if (
    name.length >= ACCOUNT_USERNAME_MIN &&
    name.length <= ACCOUNT_USERNAME_MAX &&
    /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]*$/u.test(name)
  ) return name;
}
