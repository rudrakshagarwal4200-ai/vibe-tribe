export function gameUrl(path: string): string {
  return new URL(path, import.meta.env.VITE_GAME_ORIGIN || location.origin).href;
}

export function gameSocket(path: string): string {
  const url = new URL(gameUrl(path));
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}
