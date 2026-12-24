// Deterministic Seeded PRNG (Mulberry32) for Server-Authoritative PvP & Reproducible Balance Sims
export function createSeededRng(seed = Date.now()) {
  let a = seed >>> 0;
  function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  next.state = () => a >>> 0; // createSeededRng(next.state()) goes on with the same numbers
  return next;
}
