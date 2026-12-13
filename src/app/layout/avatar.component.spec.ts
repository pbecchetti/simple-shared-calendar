import { colorFor, initials } from './avatar.component';
import { largerPhoto } from '../core/services/user.service';

describe('initials', () => {
  it('takes the first letters of the first and last words', () => {
    expect(initials('Camille Martin')).toBe('CM');
    expect(initials('jean pierre dupont')).toBe('JD');
  });

  it('handles a single word and an empty name', () => {
    expect(initials('Léa')).toBe('L');
    expect(initials('   ')).toBe('?');
  });
});

describe('colorFor', () => {
  it('always gives the same color for the same name', () => {
    expect(colorFor('Camille')).toBe(colorFor('Camille'));
  });
});

describe('largerPhoto', () => {
  it('asks Google for a bigger picture', () => {
    expect(largerPhoto('https://lh3.googleusercontent.com/a/abc=s96-c')).toBe(
      'https://lh3.googleusercontent.com/a/abc=s256-c',
    );
  });

  it('asks Facebook for the large picture', () => {
    expect(largerPhoto('https://graph.facebook.com/123/picture')).toBe(
      'https://graph.facebook.com/123/picture?type=large',
    );
  });

  it('returns null without a photo', () => {
    expect(largerPhoto(null)).toBeNull();
    expect(largerPhoto('')).toBeNull();
  });
});
