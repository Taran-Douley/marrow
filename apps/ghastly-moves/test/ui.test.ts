import { describe, expect, it } from 'vitest';
import { contrastRatio, defaultProfile } from '@marrow/skeleton';
import { resolveLook } from '@marrow/skeleton/web';
import { GHASTLY_LOOK } from '../src/ui/screens';

describe('the in-game menus look', () => {
  it('text is at least 4.5 to 1 and lines at least 3 to 1 on the menu panel, in every theme', () => {
    const base = defaultProfile();
    for (const profile of [base, { ...base, theme: 'high-contrast' as const }, { ...base, palette: 'colourblind' as const }]) {
      const look = resolveLook(GHASTLY_LOOK, profile);
      for (const text of [look.ink, look.dim, look.accent]) expect(contrastRatio(text, look.mid)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(look.line, look.mid)).toBeGreaterThanOrEqual(3);
    }
  });
});