/**
 * Parses an optional integer seed from a URL query string.
 * @param {string} search URL search string such as "?seed=42".
 * @returns {number | null} Parsed integer seed or null when absent or invalid.
 */
export function parseSeedFromSearch(search) {
  const params = new URLSearchParams(search);
  const rawSeed = params.get('seed');
  if (rawSeed === null || rawSeed.trim() === '') {
    return null;
  }
  const parsed = Number(rawSeed);
  if (!Number.isSafeInteger(parsed)) {
    return null;
  }
  return parsed;
}

/**
 * Creates a deterministic pseudo-random number generator (Mulberry32) returning values in [0, 1).
 * @param {number} seed Integer seed value.
 * @returns {() => number} Deterministic RNG function suitable for createDeck and createInitialState.
 */
export function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
