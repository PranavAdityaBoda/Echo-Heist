// Saved stars and the mute setting. The game still runs if storage is unavailable.
const KEY = 'echo-heist';

export function loadProgress(levelCount) {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY));
  } catch {
    // Blocked or damaged storage: start fresh.
  }
  const stars = Array.from({ length: levelCount }, (_, i) => {
    const value = saved?.stars?.[i];
    return [1, 2, 3].includes(value) ? value : 0;
  });
  return { stars, muted: saved?.muted === true };
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Blocked or full storage: progress lasts until the page closes.
  }
}
