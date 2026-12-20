import { inviteLink, safeRedirect } from './invite';

describe('inviteLink', () => {
  it('opens the join page with the code', () => {
    expect(inviteLink('ABC123', 'https://site.fr')).toBe('https://site.fr/groups/join?code=ABC123');
  });
});

describe('safeRedirect', () => {
  it('keeps a path of the site', () => {
    expect(safeRedirect('/groups/join?code=ABC123')).toBe('/groups/join?code=ABC123');
  });

  it('refuses other sites and empty values', () => {
    expect(safeRedirect('https://evil.com')).toBe('/');
    expect(safeRedirect('//evil.com')).toBe('/');
    expect(safeRedirect('/\\evil.com')).toBe('/');
    expect(safeRedirect('')).toBe('/');
    expect(safeRedirect(null)).toBe('/');
  });
});
