import { translucentTint } from '../GlassSurface';

describe('translucentTint', () => {
  it('turns opaque hex cover colors into translucent rgba tints', () => {
    expect(translucentTint('#E07A8F')).toBe('rgba(224, 122, 143, 0.32)');
    expect(translucentTint('#abc')).toBe('rgba(170, 187, 204, 0.32)');
  });

  it('keeps colors that already carry alpha and ignores missing tints', () => {
    expect(translucentTint('rgba(1, 2, 3, 0.5)')).toBe('rgba(1, 2, 3, 0.5)');
    expect(translucentTint(undefined)).toBeUndefined();
  });
});
