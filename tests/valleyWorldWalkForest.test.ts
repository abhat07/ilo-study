import { it } from 'vitest';
import { worldWalk } from './helpers/worldWalk';

it('everyone in the forest who is not in a walking herd fits the map for ten minutes, and no foot slides', () => worldWalk(-Infinity, 0), 600_000);
