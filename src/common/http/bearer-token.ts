export function bearerToken(header?: string): string | null {
  if (!header) {
    return null;
  }

  const [scheme, ...rest] = header.trim().split(/\s+/);

  if (scheme?.toLowerCase() !== 'bearer') {
    return null;
  }

  const token = rest.join('');

  return token || null;
}
