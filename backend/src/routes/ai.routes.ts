import { Router, type RequestHandler } from 'express';
import type { AiController } from '../controllers/ai.controller';
import { validate } from '../middlewares/validate';
import {
  assistantBodySchema,
  grammarBodySchema,
  tagsBodySchema,
  titleBodySchema,
} from '../validators/ai.schemas';

export interface AiRouterDeps {
  controller: AiController;
  requireAuth: RequestHandler;
  /** Runs after requireAuth: it counts per user. */
  rateLimiter: RequestHandler;
}

/** Writing help, which only suggests, and the assistant, which can change the user's notes. */
export function createAiRouter({ controller, requireAuth, rateLimiter }: AiRouterDeps): Router {
  const router = Router();
  router.use(requireAuth, rateLimiter);

  /**
   * @openapi
   * /ai/title:
   *   post:
   *     tags: [AI]
   *     summary: Suggest a title
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/AiTitleBody' }
   *           example: { content: '<p>Milk, eggs, bread and tea</p>' }
   *     responses:
   *       '200': { $ref: '#/components/responses/AiTitle' }
   *       '400': { $ref: '#/components/responses/InvalidNote' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/AiBusy' }
   *       '502': { $ref: '#/components/responses/AiFailed' }
   *       '503': { $ref: '#/components/responses/AiUnavailable' }
   */
  router.post('/title', validate({ body: titleBodySchema }), controller.title);

  /**
   * @openapi
   * /ai/grammar:
   *   post:
   *     tags: [AI]
   *     summary: Correct spelling and grammar
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/AiGrammarBody' }
   *           example: { content: '<p>Their going too the market</p>' }
   *     responses:
   *       '200': { $ref: '#/components/responses/AiGrammar' }
   *       '400': { $ref: '#/components/responses/InvalidNote' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/AiBusy' }
   *       '502': { $ref: '#/components/responses/AiFailed' }
   *       '503': { $ref: '#/components/responses/AiUnavailable' }
   */
  router.post('/grammar', validate({ body: grammarBodySchema }), controller.grammar);

  /**
   * @openapi
   * /ai/tags:
   *   post:
   *     tags: [AI]
   *     summary: Suggest labels
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/AiTagsBody' }
   *           example: { title: Sprint review, content: '<p>Show the new page</p>' }
   *     responses:
   *       '200': { $ref: '#/components/responses/AiTags' }
   *       '400': { $ref: '#/components/responses/InvalidNote' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/AiBusy' }
   *       '502': { $ref: '#/components/responses/AiFailed' }
   *       '503': { $ref: '#/components/responses/AiUnavailable' }
   */
  router.post('/tags', validate({ body: tagsBodySchema }), controller.tags);

  /**
   * @openapi
   * /ai/assistant:
   *   post:
   *     tags: [AI]
   *     summary: Ask the assistant, which can also change notes
   *     description: >-
   *       Send the last messages of the conversation; the server does not store it.
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/AssistantBody' }
   *           example: { messages: [{ role: user, content: Any reminders? }], timeZone: UTC }
   *     responses:
   *       '200': { $ref: '#/components/responses/Assistant' }
   *       '400': { $ref: '#/components/responses/Invalid' }
   *       '401': { $ref: '#/components/responses/Unauthorized' }
   *       '429': { $ref: '#/components/responses/AiBusy' }
   *       '502': { $ref: '#/components/responses/AiFailed' }
   *       '503': { $ref: '#/components/responses/AiUnavailable' }
   */
  router.post('/assistant', validate({ body: assistantBodySchema }), controller.assistant);

  return router;
}
