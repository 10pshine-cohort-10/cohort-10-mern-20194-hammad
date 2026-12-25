import { emailTakenError, type UserRepository } from '../repositories/user.repository';
import { toPublicUser, type PublicUser } from '../types/user';
import { UnauthorizedError } from '../utils/AppError';
import type { TokenService } from '../utils/jwt';
import type { PasswordHasher } from '../utils/password';
import type { LoginBody, RegisterBody } from '../validators/auth.schemas';
import type { EmailVerificationService } from './emailVerification.service';

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export interface AuthService {
  register(input: RegisterBody): Promise<AuthResult>;
  login(input: LoginBody): Promise<AuthResult>;
  getCurrentUser(userId: string): Promise<PublicUser>;
}

export interface AuthServiceDeps {
  users: UserRepository;
  passwords: PasswordHasher;
  tokens: TokenService;
  verification: Pick<EmailVerificationService, 'sendFirst'>;
}

/** One message for unknown email and wrong password, so login can't reveal who has an account. */
export const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

/** A valid session whose account was deleted in the meantime. */
export function accountGoneError(): UnauthorizedError {
  return new UnauthorizedError('Your account no longer exists', 'USER_NOT_FOUND');
}

export function createAuthService({
  users,
  passwords,
  tokens,
  verification,
}: AuthServiceDeps): AuthService {
  // Compared against when the email is unknown, so both failures take about as long.
  let dummyHash: Promise<string> | undefined;
  const getDummyHash = (): Promise<string> =>
    (dummyHash ??= passwords.hash('timing-equalizer-not-a-real-password-1'));

  return {
    async register({ name, email, password }) {
      if (await users.findByEmail(email)) throw emailTakenError();
      const passwordHash = await passwords.hash(password);
      const user = await users.create({ name, email, passwordHash });
      // Not awaited: a slow mail server must not slow down signing up.
      void verification.sendFirst(user);
      const token = tokens.sign({ sub: user.id, tv: user.tokenVersion });
      return { user: toPublicUser(user), token };
    },

    async login({ email, password }) {
      const user = await users.findByEmail(email);
      const passwordMatches = await passwords.compare(
        password,
        user ? user.passwordHash : await getDummyHash(),
      );
      if (!user || !passwordMatches) {
        throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE, 'INVALID_CREDENTIALS');
      }
      const { passwordHash, ...record } = user;
      const token = tokens.sign({ sub: record.id, tv: record.tokenVersion });
      return { user: toPublicUser(record), token };
    },

    async getCurrentUser(userId) {
      const user = await users.findById(userId);
      if (!user) throw accountGoneError();
      return toPublicUser(user);
    },
  };
}
