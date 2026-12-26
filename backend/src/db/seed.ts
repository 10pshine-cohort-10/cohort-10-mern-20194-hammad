// npm run seed: creates the demo account (demo@inkwell.dev / Demo1234) and its notes in the
// database from backend/.env. Safe to run again. Refuses to run in production.
import { createFileStorage } from '../config/cloudinary';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { Label } from '../models/label.model';
import { Note } from '../models/note.model';
import { User } from '../models/user.model';
import { createLabelRepository } from '../repositories/label.repository';
import { createNoteRepository } from '../repositories/note.repository';
import { createUserRepository } from '../repositories/user.repository';
import { createNoteService } from '../services/note.service';
import { createPasswordHasher } from '../utils/password';
import { connect, disconnect } from './connect';
import { DEMO_USER, seedDemoData } from './demoSeed';

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo data when NODE_ENV=production');
  }

  await connect(env.MONGODB_URI);
  try {
    // The unique indexes (email, label name) must exist before the first insert.
    await Promise.all([User.init(), Label.init()]);
    const notes = createNoteRepository(Note);
    const labels = createLabelRepository(Label);
    const result = await seedDemoData({
      users: createUserRepository(User),
      notes,
      labels,
      noteService: createNoteService({
        notes,
        labels,
        trashRetentionDays: env.TRASH_RETENTION_DAYS,
      }),
      passwords: createPasswordHasher(),
      files: createFileStorage(env, logger),
    });
    logger.info(
      {
        userId: result.userId,
        createdUser: result.createdUser,
        removedNotes: result.removedNotes,
        createdNotes: result.createdNotes,
        createdLabels: result.createdLabels,
      },
      'seed.completed',
    );
    // A plain line for the person running the command (the demo password is public).
    process.stdout.write(
      `\nDemo account ready. Log in with ${DEMO_USER.email} / ${DEMO_USER.password}\n`,
    );
  } finally {
    await disconnect();
  }
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'seed.failed');
  process.exitCode = 1;
});
