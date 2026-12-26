import { it } from 'vitest';
import { worldWalk } from './helpers/worldWalk';

it('everyone in the plain who is not in a walking herd fits the map for ten minutes, and no foot slides', () => worldWalk(0, 500), 600_000);
