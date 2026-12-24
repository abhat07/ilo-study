import { it } from 'vitest';
import { worldWalk } from './helpers/worldWalk';

it('everyone in the coast and sea who is not in a walking herd fits the map for ten minutes, and no foot slides', () => worldWalk(500, Infinity), 300_000);
