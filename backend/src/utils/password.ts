import bcrypt from 'bcryptjs';

export const BCRYPT_ROUNDS = 12;

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  compare(password: string, hash: string): Promise<boolean>;
}

export function createPasswordHasher(rounds = BCRYPT_ROUNDS): PasswordHasher {
  return {
    hash: (password) => bcrypt.hash(password, rounds),
    compare: (password, hash) => bcrypt.compare(password, hash),
  };
}
