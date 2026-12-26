// A valley that has only just begun, and one of each kind.
import { it } from 'vitest';
import { homesFor } from '../src/valley/herd';
import { first, hold, lively, living, valley } from './helpers/valleyLife';

const one = homesFor(() => 1);
it.each([['the first 12 places', first(12)], ['one of each, forest and bend', [...living('forest', one), ...living('bend', one)]], ['one of each, plain', living('plain', one)], ['one of each, coast', living('coast', one)]])('is lively with %s', (_, homes) => { hold(lively(valley(homes))); }, 600_000);
