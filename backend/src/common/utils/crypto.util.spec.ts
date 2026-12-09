import { generateRandomToken, hashPassword, sha256Hex, verifyPassword } from './crypto.util';

describe('crypto.util', () => {
  it('hashes and verifies passwords with per-call random salt', () => {
    const hash1 = hashPassword('NexoraStrong!2026');
    const hash2 = hashPassword('NexoraStrong!2026');
    expect(hash1).not.toEqual(hash2);
    expect(verifyPassword('NexoraStrong!2026', hash1)).toBe(true);
    expect(verifyPassword('WrongPassword', hash1)).toBe(false);
    expect(verifyPassword('NexoraStrong!2026', 'malformed')).toBe(false);
  });

  it('produces deterministic sha256 digests and random tokens', () => {
    const tok1 = generateRandomToken(16);
    const tok2 = generateRandomToken(16);
    expect(tok1).toHaveLength(32);
    expect(tok1).not.toEqual(tok2);
    expect(sha256Hex('abc')).toEqual(sha256Hex('abc'));
    expect(sha256Hex('abc')).not.toEqual(sha256Hex('abd'));
  });
});
