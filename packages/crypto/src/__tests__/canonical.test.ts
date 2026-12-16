import { canonicalJson } from '../canonical';

describe('canonicalJson', () => {
  it('sorts object keys alphabetically', () => {
    const result = canonicalJson({ z: 1, a: 2, m: 3 });
    expect(result).toBe('{"a":2,"m":3,"z":1}');
  });

  it('sorts keys recursively in nested objects', () => {
    const result = canonicalJson({ z: { y: 1, x: 2 }, a: 3 });
    expect(result).toBe('{"a":3,"z":{"x":2,"y":1}}');
  });

  it('preserves array element order', () => {
    const result = canonicalJson({ arr: [3, 1, 2] });
    expect(result).toBe('{"arr":[3,1,2]}');
  });

  it('handles null values', () => {
    const result = canonicalJson({ b: null, a: 1 });
    expect(result).toBe('{"a":1,"b":null}');
  });

  it('produces identical output for same content in different key order', () => {
    const a = canonicalJson({ foo: 1, bar: 2 });
    const b = canonicalJson({ bar: 2, foo: 1 });
    expect(a).toBe(b);
  });

  it('handles primitives at root level', () => {
    expect(canonicalJson(42)).toBe('42');
    expect(canonicalJson('hello')).toBe('"hello"');
    expect(canonicalJson(true)).toBe('true');
    expect(canonicalJson(null)).toBe('null');
  });

  it('sorts keys inside array elements', () => {
    const result = canonicalJson([{ z: 1, a: 2 }, { y: 3, b: 4 }]);
    expect(result).toBe('[{"a":2,"z":1},{"b":4,"y":3}]');
  });
});
