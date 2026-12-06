type SavedKey = 'account' | 'account-token' | 'token' | 'name' | 'settings' | 'voice-mutes';

export const browserStorage = {
  get(key: SavedKey): string | null {
    const currentKey = 'vibe-tribe-' + key;
    const current = localStorage.getItem(currentKey);
    if (current !== null) return current;
    const oldKey = 'openrp-' + key;
    const previous = localStorage.getItem(oldKey);
    if (previous !== null) {
      localStorage.setItem(currentKey, previous);
      localStorage.removeItem(oldKey);
    }
    return previous;
  },
  set(key: SavedKey, value: string): void {
    localStorage.setItem('vibe-tribe-' + key, value);
    localStorage.removeItem('openrp-' + key);
  },
  remove(key: SavedKey): void {
    localStorage.removeItem('vibe-tribe-' + key);
    localStorage.removeItem('openrp-' + key);
  },
};
