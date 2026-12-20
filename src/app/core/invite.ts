/** Link that opens the join page with the code already typed. */
export function inviteLink(code: string, origin = window.location.origin): string {
  return `${origin}/groups/join?code=${encodeURIComponent(code)}`;
}

/**
 * Where to go after signing in: only a path of this site. Anything else
 * (another site, "//evil.com", "/\\evil.com") falls back to the home page.
 */
export function safeRedirect(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/';
  }
  return value;
}
