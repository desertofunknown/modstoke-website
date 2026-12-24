// The emblems are the Manager's (src/lib/game/GameEmblem.svelte there).
const emblems = {
  'sons-of-the-forest': '<path d="M32 7 43 23H38L48 38H42L53 53H11L22 38H16L26 23H21Z"/><path d="M32 53V60"/>',
  rounds: '<circle cx="32" cy="32" r="11"/><path d="M32 9A23 23 0 0 1 54.7 28M51.9 43.5A23 23 0 0 1 24.1 53.6M12.1 43.5A23 23 0 0 1 17.2 14.4"/><path stroke-width="5" d="M54.8 35.5H54.8M17.5 49.9H17.5M23.7 10.5H23.7"/>',
  gps5: '<circle cx="32" cy="32" r="23"/><ellipse cx="32" cy="32" rx="9.5" ry="23"/><path d="M9 32H55M12.6 20H51.4M12.6 44H51.4"/>',
};
export const emblem = id => `<svg class="emblem" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${emblems[id] || ''}</svg>`;

// Our own pictures (scripts/art/scenes.py), except the forest, which is a photo taken in the game.
const scenes = { 'sons-of-the-forest': 'home/golden-mountains', rounds: 'games/rounds', gps5: 'games/gps5' };
export const sceneFiles = Object.values(scenes).flatMap(name => [`${name}-1200.webp`, `${name}-2400.webp`, `${name}-1200.jpg`]);

export const sceneImage = id => `/assets/${scenes[id]}-1200.jpg`;

export function scene(id, files, { sizes = '100vw', eager = false, alt = '' } = {}) {
  const base = `/assets/${scenes[id]}`;
  if (!files.includes(`${scenes[id]}-1200.jpg`)) return '';
  return `<picture class="scene"><source type="image/webp" srcset="${base}-1200.webp 1200w, ${base}-2400.webp 2400w" sizes="${sizes}"><img src="${base}-1200.jpg" width="1200" height="675" alt="${alt}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></picture>`;
}

export const gamePath = game => `/${game.id}/`;
