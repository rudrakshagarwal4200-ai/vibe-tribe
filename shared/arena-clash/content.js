export const fighters = [
  { id: 'ember', name: 'Ember', role: 'Rushdown', hue: '#ff9050', dark: '#6b2b24', super: 'Solar Impact', style: 'Afterburn', speed: 4.9, tempo: 0.96, shape: 0 },
  { id: 'volt', name: 'Volt', role: 'All-rounder', hue: '#a38bff', dark: '#382867', super: 'Arc Breaker', style: 'Violet Surge', speed: 4.6, tempo: 1, shape: 1 },
  { id: 'onyx', name: 'Onyx', role: 'Counter striker', hue: '#f0bc63', dark: '#594014', super: 'Fault Line', style: 'Gold Standard', speed: 4.2, tempo: 1.08, shape: 2 },
  { id: 'sable', name: 'Sable', role: 'Power fighter', hue: '#ed658b', dark: '#6f183b', super: 'Red Shift', style: 'Nightfall', speed: 4.15, tempo: 1.11, shape: 3 },
  { id: 'drift', name: 'Drift', role: 'Mobile striker', hue: '#69e1d2', dark: '#165957', super: 'Slipstream', style: 'Crosswind', speed: 5.15, tempo: 0.93, shape: 4 },
  { id: 'echo', name: 'Echo', role: 'Technical', hue: '#93c9ff', dark: '#25486f', super: 'Resonance', style: 'Overtone', speed: 4.8, tempo: 1.02, shape: 5 },
  { id: 'knoll', name: 'Knoll', role: 'Heavyweight', hue: '#c8d071', dark: '#4b5629', super: 'Overgrowth', style: 'Wild Circuit', speed: 4.1, tempo: 1.12, shape: 2 },
  { id: 'prism', name: 'Prism', role: 'Rushdown', hue: '#f49df8', dark: '#593568', super: 'Spectrum', style: 'Light Leak', speed: 5.1, tempo: 0.94, shape: 5 },
  { id: 'quake', name: 'Quake', role: 'Counter striker', hue: '#fa7157', dark: '#733b31', super: 'Aftershock', style: 'Deep Fault', speed: 4.65, tempo: 1.06, shape: 0 },
  { id: 'warden', name: 'Warden', role: 'Defender', hue: '#a7b5cc', dark: '#3b465c', super: 'Iron Lock', style: 'Deadbolt', speed: 4.35, tempo: 1.02, shape: 3 },
  { id: 'nova', name: 'Nova', role: 'All-rounder', hue: '#ffd783', dark: '#713c70', super: 'Event Horizon', style: 'White Dwarf', speed: 5, tempo: 0.95, shape: 1 },
];
export const roster = Object.fromEntries(fighters.map(fighter => [fighter.id, fighter]));
export const baseRoster = fighters.slice(0, 6).map(fighter => fighter.id);
export const circuit = fighters.slice(6).map(fighter => fighter.id);

export const stages = {
  foundry: { name: 'The Foundry', subtitle: 'Industrial arena', sky: '#20142e', horizon: '#ed785d', fog: '#574057', steel: '#3b354b', glow: '#ffad62', cool: '#9984f2' },
  relay: { name: 'Sky Relay', subtitle: 'Rooftop platform', sky: '#101d3f', horizon: '#6084d8', fog: '#34476f', steel: '#344968', glow: '#78e9f7', cool: '#cb97ff' },
  garden: { name: 'Glass Garden', subtitle: 'Overgrown greenhouse', sky: '#102e32', horizon: '#72ad88', fog: '#3a685c', steel: '#385752', glow: '#bae685', cool: '#71dbde' },
};

export const powerups = [
  { id: 'repair', name: 'Repair Kit', color: '#73e8aa', glyph: '+', health: 18 },
  { id: 'charge', name: 'Charge Cell', color: '#b49bff', glyph: 'ϟ', meter: 42 },
  { id: 'shield', name: 'Pulse Shield', color: '#77dcff', glyph: '◇', shield: 5 },
  { id: 'overdrive', name: 'Overdrive', color: '#ffac62', glyph: '↑', boost: 6 },
];

export const dailyRules = [
  { name: 'Glass Cannon', description: 'Both fighters begin at half health.', hp: 50 },
  { name: 'Heavy Hitters', description: 'Every hit deals double damage.', damage: 2 },
  { name: 'Ground Game', description: 'Super moves are disabled.', noSuper: true },
  { name: 'Sudden Death', description: 'One round settles the match.', wins: 1 },
  { name: 'Fast Clock', description: 'You have 30 seconds per round.', seconds: 30 },
  { name: 'Power Surge', description: 'Both fighters start with a full super meter.', meter: 100 },
];

export function dailyChallenge(date = new Date()) {
  const day = Math.floor(date.getTime() / 86400000);
  return {
    day,
    rule: dailyRules[day % dailyRules.length],
    ids: [baseRoster[day % baseRoster.length], baseRoster[(day + 2) % baseRoster.length]],
    stage: Object.keys(stages)[day % Object.keys(stages).length],
  };
}
