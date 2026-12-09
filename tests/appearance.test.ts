import { describe, expect, it } from 'vitest';
import { resolveScheme } from '../src/settings';

describe('appearance', () => {
  it('System follows the Mac; Light and Dark override it', () => {
    expect(resolveScheme('system', true)).toBe('dark');
    expect(resolveScheme('system', false)).toBe('light');
    expect(resolveScheme('light', true)).toBe('light');
    expect(resolveScheme('dark', false)).toBe('dark');
  });
});
