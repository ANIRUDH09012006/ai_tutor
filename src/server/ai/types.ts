export type Evidence = {
  unitId: string;
  sourceId: string;
  sourceRevision: number;
  page?: number;
  section?: string;
  text: string;
};

export type AiTask = 'plan' | 'lesson' | 'questions' | 'grade' | 'explore';

export type AiRequest = {
  task: AiTask;
  system: string;
  prompt: string;
  evidence: Evidence[];
  jsonSchema?: Record<string, unknown>;
  temperature?: number;
  maxOutputTokens?: number;
};

export type AiResponse = {
  text: string;
  provider: 'gemini';
  model: string;
  requestId?: string;
  usage?: { inputTokens?: number; outputTokens?: number };
};

export interface TextModel {
  generate(request: AiRequest): Promise<AiResponse>;
}
