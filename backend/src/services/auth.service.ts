import type { UserRepository } from '../repositories/user.repository';
import { toPublicUser, type PublicUser } from '../types/user';
import { ConflictError, UnauthorizedError } from '../utils/AppError';
import type { TokenService } from '../utils/jwt';
import type { PasswordHasher } from '../utils/password';
import type { LoginBody, RegisterBody } from '../validators/auth.schemas';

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
}

/** One message for unknown email and wrong password, so login can't reveal who has an account. */
export const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

export function createAuthService({ users, passwords, tokens }: AuthServiceDeps): AuthService {
  // Compared against when the email is unknown, so both failures take about as long.
  let dummyHash: Promise<string> | undefined;
  const getDummyHash = (): Promise<string> =>
    (dummyHash ??= passwords.hash('timing-equalizer-not-a-real-password-1'));

  return {
    async register({ name, email, password }) {
      if (await users.findByEmail(email)) {
        throw new ConflictError('An account with this email already exists', 'EMAIL_TAKEN', [
          { field: 'email', location: 'body', message: 'Email is already registered' },
        ]);
      }
      const passwordHash = await passwords.hash(password);
      const user = await users.create({ name, email, passwordHash });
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
      if (!user) throw new UnauthorizedError('Your account no longer exists', 'USER_NOT_FOUND');
      return toPublicUser(user);
    },
  };
}
