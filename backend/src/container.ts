import type { RequestHandler } from 'express';
import { env } from './config/env';
import { createAuthController, type AuthController } from './controllers/auth.controller';
import { createNoteController, type NoteController } from './controllers/note.controller';
import { createUserController, type UserController } from './controllers/user.controller';
import { createRequireAuth } from './middlewares/auth';
import { Note } from './models/note.model';
import { User } from './models/user.model';
import { createNoteRepository } from './repositories/note.repository';
import { createUserRepository } from './repositories/user.repository';
import { createAuthService } from './services/auth.service';
import { createNoteService } from './services/note.service';
import { createUserService } from './services/user.service';
import type { AuthCookieConfig } from './utils/cookies';
import { durationToMs } from './utils/duration';
import { createTokenService } from './utils/jwt';
import { createPasswordHasher } from './utils/password';

/** Everything the routers need, wired together once, with the real models. */
export interface Container {
  requireAuth: RequestHandler;
  authController: AuthController;
  noteController: NoteController;
  userController: UserController;
}

export function createContainer(): Container {
  const sessionMs = durationToMs(env.JWT_EXPIRES_IN);

  const cookie: AuthCookieConfig = {
    secure: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
    maxAgeMs: sessionMs,
  };

  const users = createUserRepository(User);
  const notes = createNoteRepository(Note);
  const passwords = createPasswordHasher();
  const tokens = createTokenService({
    secret: env.JWT_SECRET,
    expiresInSeconds: Math.floor(sessionMs / 1000),
  });
  const authService = createAuthService({ users, passwords, tokens });

  return {
    requireAuth: createRequireAuth({ tokens, users }),
    authController: createAuthController({ authService, cookie }),
    noteController: createNoteController({
      noteService: createNoteService({ notes, trashRetentionDays: env.TRASH_RETENTION_DAYS }),
    }),
    userController: createUserController({
      userService: createUserService({ users, notes, passwords, tokens }),
      cookie,
    }),
  };
}
