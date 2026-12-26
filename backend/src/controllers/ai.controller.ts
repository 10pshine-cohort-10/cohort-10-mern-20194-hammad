import type { Request, RequestHandler, Response } from 'express';
import type { AiService } from '../services/ai.service';
import type { AssistantService } from '../services/assistant/assistant.service';
import type { AssistantAnswer, GrammarResult, LabelSuggestion } from '../types/ai';
import type { ApiSuccess } from '../types/api';
import { asyncHandler } from '../utils/asyncHandler';
import { currentUserId } from '../utils/currentUserId';
import type { AssistantBody, GrammarBody, TagsBody, TitleBody } from '../validators/ai.schemas';

export interface AiControllerDeps {
  aiService: AiService;
  assistant: AssistantService;
}

export interface AiController {
  title: RequestHandler;
  grammar: RequestHandler;
  tags: RequestHandler;
  assistant: RequestHandler;
}

/** Runs one AI request and logs who asked for what and how long it took, never any text. */
async function timed<T>(
  req: Pick<Request<object, unknown, unknown>, 'log'>,
  userId: string,
  action: string,
  run: () => Promise<T>,
): Promise<T> {
  const start = Date.now();
  const result = await run();
  req.log.info({ userId, action, durationMs: Date.now() - start }, 'ai.request');
  return result;
}

export function createAiController({ aiService, assistant }: AiControllerDeps): AiController {
  return {
    title: asyncHandler<object, unknown, TitleBody>(
      async (req, res: Response<ApiSuccess<{ title: string }>>) => {
        const title = await timed(req, currentUserId(req), 'title', () =>
          aiService.generateTitle(req.body),
        );
        res.json({ success: true, data: { title } });
      },
    ),

    grammar: asyncHandler<object, unknown, GrammarBody>(
      async (req, res: Response<ApiSuccess<GrammarResult>>) => {
        const data = await timed(req, currentUserId(req), 'grammar', () =>
          aiService.fixGrammar(req.body),
        );
        res.json({ success: true, data });
      },
    ),

    tags: asyncHandler<object, unknown, TagsBody>(
      async (req, res: Response<ApiSuccess<{ labels: LabelSuggestion[] }>>) => {
        const userId = currentUserId(req);
        const labels = await timed(req, userId, 'tags', () =>
          aiService.suggestTags(userId, req.body),
        );
        res.json({ success: true, data: { labels } });
      },
    ),

    assistant: asyncHandler<object, unknown, AssistantBody>(
      async (req, res: Response<ApiSuccess<AssistantAnswer>>) => {
        const userId = currentUserId(req);
        const data = await timed(req, userId, 'assistant', () =>
          assistant.answer(userId, req.body, ({ tool, noteId, ok }) =>
            req.log.info({ userId, noteId, action: tool, ok }, 'assistant.tool'),
          ),
        );
        res.json({ success: true, data });
      },
    ),
  };
}
