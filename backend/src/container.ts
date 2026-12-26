import type { RequestHandler } from 'express';
import { createFileStorage, type FileStorage } from './config/cloudinary';
import { env } from './config/env';
import { createGroqClient, type AiClient } from './config/groq';
import { logger } from './config/logger';
import { createMailer, type Mailer } from './config/mailer';
import { createAiController, type AiController } from './controllers/ai.controller';
import { createAuthController, type AuthController } from './controllers/auth.controller';
import { createLabelController, type LabelController } from './controllers/label.controller';
import { createNoteController, type NoteController } from './controllers/note.controller';
import {
  createTransferController,
  type TransferController,
} from './controllers/transfer.controller';
import { createUploadController, type UploadController } from './controllers/upload.controller';
import { createUserController, type UserController } from './controllers/user.controller';
import { createAuthenticate, createRequireAuth, type Authenticate } from './middlewares/auth';
import {
  createRateLimiters,
  DEFAULT_RATE_LIMITS,
  NO_RATE_LIMITS,
  type RateLimiters,
  type RateLimits,
} from './middlewares/rateLimiter';
import { AuthToken } from './models/authToken.model';
import { Label } from './models/label.model';
import { Note } from './models/note.model';
import { User } from './models/user.model';
import { createAuthTokenRepository } from './repositories/authToken.repository';
import { createLabelRepository } from './repositories/label.repository';
import { createNoteRepository } from './repositories/note.repository';
import { createUserRepository } from './repositories/user.repository';
import { createAiService } from './services/ai.service';
import { createAssistantService } from './services/assistant/assistant.service';
import { createAssistantTools } from './services/assistant/tools';
import { createAuthService } from './services/auth.service';
import { createEmailVerificationService } from './services/emailVerification.service';
import { createLabelService } from './services/label.service';
import { createNoteService } from './services/note.service';
import { createPasswordResetService } from './services/passwordReset.service';
import { noRealtime, type RealtimeService } from './services/realtime.service';
import { createTransferService } from './services/transfer.service';
import { createUploadService } from './services/upload.service';
import { createUserService } from './services/user.service';
import type { AuthCookieConfig } from './utils/cookies';
import { durationToMs } from './utils/duration';
import { createTokenService } from './utils/jwt';
import { createPasswordHasher } from './utils/password';

/** Everything the routers need, wired together once, with the real models. */
export interface Container {
  requireAuth: RequestHandler;
  /** requireAuth's checks, for sockets. */
  authenticate: Authenticate;
  authController: AuthController;
  noteController: NoteController;
  transferController: TransferController;
  uploadController: UploadController;
  labelController: LabelController;
  userController: UserController;
  aiController: AiController;
  rateLimiters: RateLimiters;
  /** Whether to serve the API documentation. */
  docs: boolean;
}

/** What the server or a test puts in place of the defaults. */
export interface ContainerOptions {
  realtime?: RealtimeService;
  mailer?: Mailer;
  ai?: AiClient;
  files?: FileStorage;
  /** Replaces some of the limits. In tests all are off unless set here. */
  rateLimits?: Partial<RateLimits>;
  docs?: boolean;
}

export function createContainer({
  realtime = noRealtime,
  mailer = createMailer(env, logger),
  ai = createGroqClient(env, logger),
  files = createFileStorage(env, logger),
  rateLimits,
  docs = env.ENABLE_DOCS ?? env.NODE_ENV !== 'production',
}: ContainerOptions = {}): Container {
  const sessionMs = durationToMs(env.JWT_EXPIRES_IN);

  const cookie: AuthCookieConfig = {
    secure: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
    maxAgeMs: sessionMs,
  };

  const users = createUserRepository(User);
  const notes = createNoteRepository(Note);
  const labels = createLabelRepository(Label);
  const authTokens = createAuthTokenRepository(AuthToken);
  const passwords = createPasswordHasher();
  const tokens = createTokenService({
    secret: env.JWT_SECRET,
    expiresInSeconds: Math.floor(sessionMs / 1000),
  });
  const verification = createEmailVerificationService({
    users,
    authTokens,
    mailer,
    clientUrl: env.CLIENT_URL,
    realtime,
  });
  const passwordReset = createPasswordResetService({
    users,
    authTokens,
    passwords,
    mailer,
    clientUrl: env.CLIENT_URL,
    log: logger,
    realtime,
  });
  const authService = createAuthService({ users, passwords, tokens, verification });

  const noteService = createNoteService({
    notes,
    labels,
    trashRetentionDays: env.TRASH_RETENTION_DAYS,
    realtime,
    files,
  });
  const labelService = createLabelService({ labels, notes, realtime });
  const userService = createUserService({
    users,
    notes,
    labels,
    authTokens,
    passwords,
    tokens,
    realtime,
    files,
  });
  const assistant = createAssistantService({
    ai,
    tools: createAssistantTools({ noteService, labelService, userService }),
  });

  return {
    requireAuth: createRequireAuth({ tokens, users }),
    authenticate: createAuthenticate({ tokens, users }),
    authController: createAuthController({ authService, verification, passwordReset, cookie }),
    noteController: createNoteController({
      noteService,
    }),
    transferController: createTransferController({
      transferService: createTransferService({ notes, labels, realtime }),
    }),
    uploadController: createUploadController({
      uploadService: createUploadService({ notes, users, files, realtime }),
    }),
    labelController: createLabelController({
      labelService,
    }),
    userController: createUserController({
      userService,
      cookie,
    }),
    aiController: createAiController({ aiService: createAiService({ ai, labels }), assistant }),
    rateLimiters: createRateLimiters({
      ...(env.NODE_ENV === 'test' ? NO_RATE_LIMITS : DEFAULT_RATE_LIMITS),
      ...rateLimits,
    }),
    docs,
  };
}
