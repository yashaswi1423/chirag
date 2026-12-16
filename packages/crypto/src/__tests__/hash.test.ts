import { sha256Hex, hashPayload } from '../hash';

describe('sha256Hex', () => {
  it('returns a 64-char lowercase hex string', () => {
    const result = sha256Hex('hello');
    expect(result).toHaveLength(64);
    expect(result).toMatch(/^[0-9a-f]+$/);
  });

  it('is deterministic', () => {
    expect(sha256Hex('test')).toBe(sha256Hex('test'));
  });

  it('produces different hashes for different inputs', () => {
    expect(sha256Hex('a')).not.toBe(sha256Hex('b'));
  });

  it('matches known SHA-256 value', () => {
    // SHA-256 of empty string
    expect(sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});

describe('hashPayload', () => {
  it('returns canonical string and 64-char hex hash', () => {
    const { canonical, hash } = hashPayload({ b: 2, a: 1 });
    expect(canonical).toBe('{"a":1,"b":2}');
    expect(hash).toHaveLength(64);
  });

  it('produces the same hash regardless of key order', () => {
    const { hash: h1 } = hashPayload({ foo: 1, bar: 2 });
    const { hash: h2 } = hashPayload({ bar: 2, foo: 1 });
    expect(h1).toBe(h2);
  });

  it('detects tampered payloads — any change produces different hash', () => {
    const { hash: original } = hashPayload({ stage: 'COLLECTION', mass_kg: 10 });
    const { hash: tampered } = hashPayload({ stage: 'COLLECTION', mass_kg: 100 });
    expect(original).not.toBe(tampered);
  });
});
