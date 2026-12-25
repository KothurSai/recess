import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { rngFrom, ROOM_CODE_ALPHABET, type Rng } from '@recess/shared';

const scryptNow = promisify(scryptCb) as (pw: string, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;

/**
 * One password at a time, with a breather after each. Hashing is meant to be slow; several at once (a class
 * signing up together) would take the whole of a small server's CPU and freeze everyone's games.
 */
let line: Promise<unknown> = Promise.resolve();
function scrypt(...args: Parameters<typeof scryptNow>): Promise<Buffer> {
  const mine = line.then(async () => {
    const t = performance.now();
    const out = await scryptNow(...args);
    return { out, took: performance.now() - t };
  });
  line = mine.then(({ took }) => new Promise((r) => setTimeout(r, Math.min(250, took / 2))), () => undefined);
  return mine.then((m) => m.out);
}

// scrypt N=2^15, r=8, p=1 (~32MB, OWASP-recommended range). Format: scrypt$N$r$p$salt$hash
const N = 1 << 15;
const R = 8;
const P = 1;
const KEYLEN = 32;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password.normalize('NFKC'), salt, KEYLEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !n || !r || !p || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64url'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: 64 * 1024 * 1024,
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** A dummy hash so login timing is similar for unknown users. */
let dummyHash: Promise<string> | null = null;
export const getDummyHash = () => (dummyHash ??= hashPassword('not-a-real-password'));

export const newToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export function newRoomCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) out += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  return out;
}

/** Cryptographically strong RNG for all authoritative game randomness. */
export const secureRng = (): Rng => rngFrom(() => randomInt(0, 2 ** 47) / 2 ** 47);
