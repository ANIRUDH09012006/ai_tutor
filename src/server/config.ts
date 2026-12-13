import { z } from 'zod';

const envSchema = z.object({
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_TEXT_MODEL: z.string().min(1).default('gemini-2.5-flash'),
  GEMINI_EMBEDDING_MODEL: z.string().min(1).default('gemini-embedding-001'),
  GEMINI_API_BASE_URL: z.string().url().default('https://generativelanguage.googleapis.com/v1beta'),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().max(32768).default(4096),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().max(120000).default(45000),
});

export type RuntimeConfig = z.infer<typeof envSchema>;

export function getConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  return envSchema.parse(env);
}

export function requireGeminiConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig & { GEMINI_API_KEY: string } {
  const config = getConfig(env);
  if (!config.GEMINI_API_KEY) throw new Error('Gemini is not configured. Set GEMINI_API_KEY in the private server environment.');
  return config as RuntimeConfig & { GEMINI_API_KEY: string };
}
