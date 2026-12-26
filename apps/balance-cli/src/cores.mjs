// How many matches are played side by side: every core, or RO_CORES of them (balance.mjs --cores=4) when the computer is needed for something else
import { cpus } from 'node:os';
export const CORES = Array.from({ length: Math.max(1, Math.min(+process.env.RO_CORES || cpus().length || 1, 64)) });
