import { noFiles, type FileRemover } from '../config/cloudinary';
import type { LabelRepository } from '../repositories/label.repository';
import type { NoteRepository } from '../repositories/note.repository';
import type { UserRepository } from '../repositories/user.repository';
import type { NoteService } from '../services/note.service';
import type { PasswordHasher } from '../utils/password';

export const DEMO_USER = {
  name: 'Demo User',
  email: 'demo@inkwell.dev',
  password: 'Demo1234',
} as const;

/** The demo labels; DEMO_NOTES refer to them by name. */
export const DEMO_LABELS = ['Personal', 'Work'] as const;

/** One demo note: a text note (content) or a checklist (checklist). */
export interface DemoNote {
  title: string;
  content: string;
  checklist?: { text: string; isChecked: boolean }[];
  labels?: (typeof DEMO_LABELS)[number][];
}

/**
 * The demo notes, newest first (the dashboard shows the most recently updated first). They
 * show off the editor: headings, marks, lists, quotes, code and links, plus one checklist.
 */
export const DEMO_NOTES: DemoNote[] = [
  {
    title: 'Welcome to Inkwell ✍️',
    content:
      '<p>This is your demo notebook. Click any note to open the editor, or use ' +
      '<strong>Take a note…</strong> to start a new one.</p>' +
      '<ul><li><p><strong>Bold</strong>, <em>italic</em>, <u>underline</u> and <s>strike</s></p></li>' +
      '<li><p>Headings, lists, quotes and code blocks</p></li>' +
      '<li><p>Links such as <a href="https://github.com/10pshine-cohort-10">the cohort on GitHub</a></p></li></ul>' +
      '<p>Press <code>Ctrl+S</code> to save while editing.</p>',
  },
  {
    title: 'Sprint 3 planning',
    labels: ['Work'],
    content:
      '<h2>Goals</h2><ol><li><p>Ship the notes dashboard</p></li><li><p>Rich-text editor with ' +
      'save and cancel</p></li><li><p>Demo to mentors on Friday</p></li></ol>' +
      '<h2>Risks</h2><ul><li><p>Bundle size after adding the editor</p></li>' +
      '<li><p>CodeRabbit rate limits on big PRs</p></li></ul>',
  },
  {
    title: 'Groceries',
    labels: ['Personal'],
    content: '',
    checklist: [
      { text: 'Milk and eggs', isChecked: true },
      { text: 'Basmati rice (5 kg)', isChecked: false },
      { text: 'Tomatoes, onions, ginger, garlic', isChecked: false },
      { text: 'Green tea', isChecked: true },
      { text: 'Something sweet 🍫', isChecked: false },
    ],
  },
  {
    title: 'Book notes: Atomic Habits',
    content:
      '<blockquote><p>You do not rise to the level of your goals. You fall to the level of ' +
      'your systems.</p></blockquote><p>Four laws: make it <strong>obvious</strong>, ' +
      '<strong>attractive</strong>, <strong>easy</strong> and <strong>satisfying</strong>.</p>',
  },
  {
    title: 'Useful git commands',
    labels: ['Work'],
    content:
      '<p>Start a step from an up-to-date main:</p>' +
      '<pre><code>git checkout main\ngit pull\ngit checkout -b feat/my-step</code></pre>' +
      '<p>Merge a finished branch and keep its history:</p>' +
      '<pre><code>git merge --no-ff feat/my-step</code></pre>',
  },
  {
    title: 'Interview prep',
    labels: ['Work'],
    content:
      '<h3>Explain clearly</h3><ul><li><p>Why repositories are the only layer that touches ' +
      'Mongoose</p></li><li><p>How the httpOnly cookie protects the session</p></li>' +
      '<li><p>Why note HTML is sanitized on the server <em>and</em> in the browser</p></li></ul>',
  },
  {
    title: 'Weekend trip ideas',
    labels: ['Personal'],
    content:
      '<ol><li><p><strong>Murree</strong>: cool weather, Mall Road</p></li><li><p><strong>Naran' +
      '</strong>: Saif-ul-Malook lake (check the roads first)</p></li><li><p><strong>Lahore' +
      '</strong>: food street and the old city</p></li></ol>',
  },
  {
    title: 'Meeting notes: mentor sync',
    labels: ['Work'],
    content:
      '<p><strong>Feedback</strong></p><ul><li><p>Keep PRs small: one step, one PR</p></li>' +
      '<li><p>Show the Pino logs and the error format in the demo</p></li><li><p>Aim for 80% ' +
      'coverage on both sides</p></li></ul><p><s>Add Redux</s>: Context API is enough here.</p>',
  },
  {
    title: '',
    content:
      '<p>A note without a title works too. Good for quick thoughts that don’t need a name.</p>',
  },
  {
    title: 'Reading list',
    content:
      '<ul><li><p><a href="https://react.dev/learn">React docs: Learn</a></p></li>' +
      '<li><p><a href="https://expressjs.com/en/guide/error-handling.html">Express error ' +
      'handling</a></p></li><li><p><a href="https://www.mongodb.com/docs/manual/indexes/">MongoDB ' +
      'indexes</a></p></li></ul>',
  },
];

export interface SeedDeps {
  users: Pick<UserRepository, 'findByEmail' | 'create' | 'setPasswordHash' | 'updateById'>;
  notes: Pick<NoteRepository, 'deleteAllByUser'>;
  labels: Pick<LabelRepository, 'deleteAllByUser' | 'create'>;
  noteService: Pick<NoteService, 'create'>;
  passwords: Pick<PasswordHasher, 'hash'>;
  /** Deletes the files that were attached to the old notes. */
  files?: FileRemover;
}

export interface SeedResult {
  userId: string;
  createdUser: boolean;
  removedNotes: number;
  createdNotes: number;
  createdLabels: number;
}

/**
 * Creates the demo account and its notes. Safe to run again: the account is reused (its
 * password reset to the demo one) and its notes are replaced, so the result is always the same.
 */
export async function seedDemoData({
  users,
  notes,
  labels,
  noteService,
  passwords,
  files = noFiles,
}: SeedDeps): Promise<SeedResult> {
  const passwordHash = await passwords.hash(DEMO_USER.password);
  const existing = await users.findByEmail(DEMO_USER.email);

  let userId: string;
  if (existing) {
    userId = existing.id;
    await users.setPasswordHash(userId, passwordHash);
  } else {
    const created = await users.create({
      name: DEMO_USER.name,
      email: DEMO_USER.email,
      passwordHash,
    });
    userId = created.id;
  }

  // Nobody can open a link sent to the demo address.
  await users.updateById(userId, { isVerified: true });

  const removed = await notes.deleteAllByUser(userId);
  await files.remove(removed.files);
  await labels.deleteAllByUser(userId);
  const labelIds = new Map<string, string>();
  for (const name of DEMO_LABELS) {
    labelIds.set(name, (await labels.create(userId, name)).id);
  }

  // Oldest first, so the first note in DEMO_NOTES ends up the most recently updated.
  for (const { labels: names = [], checklist, ...note } of [...DEMO_NOTES].reverse()) {
    await noteService.create(userId, {
      ...note,
      ...(checklist && { type: 'checklist', checklist }),
      labelIds: names.flatMap((name) => labelIds.get(name) ?? []),
    });
  }

  return {
    userId,
    createdUser: !existing,
    removedNotes: removed.count,
    createdNotes: DEMO_NOTES.length,
    createdLabels: DEMO_LABELS.length,
  };
}
