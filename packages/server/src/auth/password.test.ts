import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('password hashing', () => {
  it('hashes to scrypt$16384$8$1$<salt>$<hash> with a fresh salt every time', async () => {
    const a = await hashPassword('secret12');
    const b = await hashPassword('secret12');
    expect(a).toMatch(/^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(a).not.toBe(b);
  });

  it('verifies the right password, including Vietnamese typed in decomposed form', async () => {
    const stored = await hashPassword('mậtkhẩu');
    expect(await verifyPassword('mậtkhẩu', stored)).toBe(true);
    expect(await verifyPassword('mậtkhẩu'.normalize('NFD'), stored)).toBe(true);
    expect(await verifyPassword('matkhau', stored)).toBe(false);
  });

  it('returns false for a malformed stored hash', async () => {
    expect(await verifyPassword('secret12', '')).toBe(false);
    expect(await verifyPassword('secret12', 'bcrypt$abc')).toBe(false);
    expect(await verifyPassword('secret12', 'scrypt$x$8$1$AAAA$AAAA')).toBe(false);
  });
});
