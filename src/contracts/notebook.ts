import { z } from 'zod';

export const notebookId = z.string().uuid();
export const pace = z.enum(['beginner', 'accelerated', 'balanced', 'deep']);
export const language = z.enum(['en', 'hi']);
export const notebookCreate = z.object({
  title: z.string().trim().min(1).max(120),
  goal: z.string().trim().max(1000).optional(),
  audience: z.enum(['high-school', 'university', 'professional']).default('university'),
  pace: pace.default('balanced'),
  language: language.default('en'),
}).strict();

export const checkpointRequest = z.object({
  action: z.enum(['STOP', 'REEXPLAIN', 'NEXT']),
  expectedRevision: z.number().int().nonnegative(),
  idempotencyKey: z.string().min(8).max(120),
}).strict();

export type NotebookCreate = z.infer<typeof notebookCreate>;
export type CheckpointRequest = z.infer<typeof checkpointRequest>;
