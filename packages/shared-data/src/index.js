import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dir = dirname(fileURLToPath(import.meta.url));
export const CARDS = JSON.parse(readFileSync(join(__dir, 'cards.json'), 'utf8'));
export const { HEROES, MVP_BOSSES } = JSON.parse(readFileSync(join(__dir, 'heroes.json'), 'utf8'));
export const { QUESTS, KAFRA_POOLS } = JSON.parse(readFileSync(join(__dir, 'quests.json'), 'utf8'));
export const DECKS = JSON.parse(readFileSync(join(__dir, 'decks.json'), 'utf8')); // recommended aggro / control lists
export const ASSETS_MANIFEST = JSON.parse(readFileSync(join(__dir, 'assets-manifest.json'), 'utf8'));
export * from './economy.js';
