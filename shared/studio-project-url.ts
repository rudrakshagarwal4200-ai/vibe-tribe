export const STUDIO_PROJECT_URL_LIMIT = 2048;

export function validStudioProjectUrl(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > STUDIO_PROJECT_URL_LIMIT ||
    /[\s\\\p{Cc}\p{Cf}]/u.test(value) ||
    !/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(value)
  )
    return false;
  try {
    return Boolean(new URL(value).hostname);
  } catch {
    return false;
  }
}
