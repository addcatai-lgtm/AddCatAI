/**
 * Cryptographically strong API key generation & SHA-256 hashing helpers.
 * Raw API keys are displayed once on creation and never stored in Firestore or localStorage.
 */

export async function sha256HexBrowser(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateApiKeyRaw(): {
  rawKey: string;
  keyPrefix: string;
} {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const rawKey = `sk-addcat-ai-${hex}`;
  const keyPrefix = `${rawKey.slice(0, 15)}...${rawKey.slice(-4)}`;
  return { rawKey, keyPrefix };
}

export function generateSafeId(prefix = 'id'): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${hex}`;
}
