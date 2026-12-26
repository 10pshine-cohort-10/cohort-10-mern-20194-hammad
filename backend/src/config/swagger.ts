import path from 'node:path';
import swaggerJsdoc from 'swagger-jsdoc';
import { components } from './swaggerComponents';

const definition = {
  openapi: '3.0.3',
  info: {
    title: 'Inkwell API',
    version: '1.0.0',
    description: [
      'The API of the Inkwell notes app.',
      '**To try it here:** run `POST /auth/register` or `POST /auth/login` first. The browser keeps',
      'the session cookie and sends it with every other request. The **Authorize** button is not',
      'needed: browsers do not let a page set this cookie.',
      '',
      'Every answer is `{ success: true, data }` or `{ success: false, error, requestId }`. Any',
      'request can also answer 400 `INVALID_JSON`, 413 `PAYLOAD_TOO_LARGE`, 415',
      '`UNSUPPORTED_MEDIA_TYPE` or 500 `INTERNAL_ERROR`.',
    ].join('\n'),
  },
  servers: [{ url: '/api' }],
  // Operations that work without a session say "security: []".
  security: [{ cookieAuth: [] }],
  tags: [
    { name: 'Auth', description: 'Accounts, sessions and emailed links' },
    { name: 'Notes', description: 'Your notes, checklists and reminders' },
    { name: 'Labels', description: 'Your labels' },
    { name: 'Profile', description: 'Your account' },
    { name: 'AI', description: 'Writing help and the assistant; 20 requests a minute' },
    { name: 'Health' },
  ],
  components,
};

let document: object | undefined;

/** The OpenAPI document: the above and the @openapi comments in routes/. Read once. */
export function openApiDocument(): object {
  document ??= swaggerJsdoc({
    definition,
    // .ts in development and tests, .js after a build (tsc keeps the comments). Globs want "/".
    apis: [path.join(__dirname, '../routes/*.routes.{ts,js}').replaceAll('\\', '/')],
    failOnErrors: true,
  });
  return document;
}
