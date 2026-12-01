import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const keyLength = 64;
const cost = 32_768;
const blockSize = 8;
const parallelization = 1;
const maxMemory = 64 * 1024 * 1024;

function deriveKey(password: string, salt: Buffer, N: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      keyLength,
      { N, r: blockSize, p: parallelization, maxmem: maxMemory },
      (error, key) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(Buffer.from(key));
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, cost);

  return [
    'scrypt',
    cost,
    blockSize,
    parallelization,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(
  password: string,
  encodedHash: string,
): Promise<boolean> {
  const [algorithm, nValue, rValue, pValue, saltValue, keyValue, extra] =
    encodedHash.split('$');
  const N = Number(nValue);
  const r = Number(rValue);
  const p = Number(pValue);

  if (
    algorithm !== 'scrypt' ||
    extra !== undefined ||
    ![16_384, 32_768].includes(N) ||
    r !== blockSize ||
    p !== parallelization ||
    !saltValue ||
    !keyValue
  ) {
    return false;
  }

  const salt = Buffer.from(saltValue, 'base64url');
  const expectedKey = Buffer.from(keyValue, 'base64url');

  if (salt.length !== 16 || expectedKey.length !== keyLength) {
    return false;
  }

  const actualKey = await deriveKey(password, salt, N);
  return timingSafeEqual(actualKey, expectedKey);
}
