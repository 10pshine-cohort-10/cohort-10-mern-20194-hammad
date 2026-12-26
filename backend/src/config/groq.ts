import type { Logger } from 'pino';
import { z } from 'zod';
import { AppError, TooManyRequestsError } from '../utils/AppError';
import type { Env } from './env';

const CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const AI_TIMEOUT_MS = 15_000;

export interface JsonRequest<T> {
  /** What the model has to do. Never contains anything a user wrote. */
  instructions: string;
  /** The user's text, sent apart from the instructions, as JSON. */
  data: Record<string, unknown>;
  /** The shape of the answer. The model is held to it, and the answer is checked again here. */
  schema: z.ZodType<T>;
  /** Includes the tokens the model thinks with. */
  maxTokens: number;
}

export interface AiClient {
  /**
   * Asks the model for JSON. Rejects with 503 AI_UNAVAILABLE without an API key, 429 AI_BUSY
   * over Groq's limits, and 502 AI_FAILED for anything else that goes wrong.
   */
  askJson<T>(request: JsonRequest<T>): Promise<T>;
}

export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

const completionSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullable(),
        message: z.object({ content: z.string().nullable() }),
      }),
    )
    .min(1),
});

/** Without "$schema", which isn't among the keywords Groq lists for strict schemas. */
function jsonSchemaOf(schema: z.ZodType): object {
  const { $schema: _dialect, ...rest } = z.toJSONSchema(schema);
  return rest;
}

export function aiFailedError(): AppError {
  return new AppError('The AI could not do this right now. Please try again.', 502, 'AI_FAILED');
}

/** Talks to Groq. Its errors may quote the note, so only the reason and status are logged. */
export function createGroqClient(
  { GROQ_API_KEY: apiKey, GROQ_MODEL: model }: Pick<Env, 'GROQ_API_KEY' | 'GROQ_MODEL'>,
  log: Pick<Logger, 'warn'>,
  fetchFn: FetchFn = fetch,
): AiClient {
  function fail(reason: string, status?: number): AppError {
    log.warn({ model, reason, status }, 'ai.failed');
    return aiFailedError();
  }

  return {
    async askJson({ instructions, data, schema, maxTokens }) {
      if (!apiKey) {
        throw new AppError('This server is not set up to use AI', 503, 'AI_UNAVAILABLE');
      }

      let body: unknown;
      try {
        const res = await fetchFn(CHAT_URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          // Covers reading the answer too.
          signal: AbortSignal.timeout(AI_TIMEOUT_MS),
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: instructions },
              { role: 'user', content: JSON.stringify(data) },
            ],
            max_completion_tokens: maxTokens,
            // Other models refuse the values this family takes.
            ...(model.startsWith('openai/gpt-oss') && { reasoning_effort: 'low' }),
            response_format: {
              type: 'json_schema',
              json_schema: { name: 'answer', strict: true, schema: jsonSchemaOf(schema) },
            },
          }),
        });
        if (res.status === 429) {
          log.warn({ model, reason: 'rate_limit', status: 429 }, 'ai.failed');
          throw new TooManyRequestsError(
            'The AI is busy right now. Please try again in a minute.',
            'AI_BUSY',
          );
        }
        if (!res.ok) throw fail('http', res.status);
        body = await res.json();
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw fail(err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'network');
      }

      const completion = completionSchema.safeParse(body);
      const choice = completion.data?.choices[0];
      // "length" means the answer was cut off.
      if (choice?.finish_reason !== 'stop' || !choice.message.content) throw fail('incomplete');
      try {
        return schema.parse(JSON.parse(choice.message.content));
      } catch {
        throw fail('invalid_answer');
      }
    },
  };
}
