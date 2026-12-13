import { DEFAULT_BANNER, PRESET_BANNERS, presetBannerSrc } from './banners';

describe('presetBannerSrc', () => {
  it('points to the preset SVG', () => {
    expect(presetBannerSrc('sport')).toBe('banners/sport.svg');
  });

  it('falls back to the default banner for an unknown id', () => {
    expect(presetBannerSrc('inconnue')).toBe(`banners/${DEFAULT_BANNER}.svg`);
  });

  it('offers ten banners', () => {
    expect(PRESET_BANNERS).toHaveLength(10);
  });
});
