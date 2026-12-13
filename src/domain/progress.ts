export type TheoryState = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type CheckpointAction = 'STOP' | 'REEXPLAIN' | 'NEXT';

export type TopicProgress = {
  theory: TheoryState;
  selfReportedAt?: string;
  validPracticeCount: number;
  practiceTarget: number;
  mastery: number | null;
  demonstrated: boolean;
};

export type CheckpointResult = {
  progress: TopicProgress;
  advance: boolean;
  message: 'PROGRESS_SAVED' | 'REEXPLAIN_SAME_TOPIC' | 'NEXT_TOPIC_READY';
};

export function applyCheckpoint(input: {
  action: CheckpointAction;
  progress: TopicProgress;
  coverageEligible: boolean;
  now?: Date;
}): CheckpointResult {
  const next = { ...input.progress };
  if (input.action === 'REEXPLAIN') {
    next.theory = 'IN_PROGRESS';
    return { progress: next, advance: false, message: 'REEXPLAIN_SAME_TOPIC' };
  }
  if (!input.coverageEligible) {
    return { progress: next, advance: false, message: 'PROGRESS_SAVED' };
  }
  next.theory = 'COMPLETED';
  next.selfReportedAt = (input.now ?? new Date()).toISOString();
  return {
    progress: next,
    advance: input.action === 'NEXT',
    message: input.action === 'NEXT' ? 'NEXT_TOPIC_READY' : 'PROGRESS_SAVED',
  };
}

export function overallProgress(topics: TopicProgress[]): number {
  if (topics.length === 0) return 0;
  const theory = topics.filter((topic) => topic.theory === 'COMPLETED').length / topics.length;
  const practice = topics.reduce((sum, topic) => sum + Math.min(topic.validPracticeCount / Math.max(topic.practiceTarget, 1), 1), 0) / topics.length;
  return Math.round((theory + practice) * 50);
}

export function masteryFromAttempts(previous: number | null, score: number): number {
  const safeScore = Math.max(0, Math.min(100, score)) / 100;
  const base = previous ?? 0.5;
  return 0.7 * base + 0.3 * safeScore;
}

export function masteryLabel(value: number | null, eligibleAttempts: number): 'not-yet-assessed' | 'weak' | 'developing' | 'demonstrated' {
  if (value === null || eligibleAttempts === 0) return 'not-yet-assessed';
  if (value < 0.6) return 'weak';
  if (value < 0.8 || eligibleAttempts < 3) return 'developing';
  return 'demonstrated';
}

export function nextDifficulty(current: 0 | 1 | 2 | 3, recentScores: number[]): 0 | 1 | 2 | 3 {
  const recent = recentScores.slice(-2);
  if (recent.length < 2) return current;
  if (recent.every((score) => score >= 80)) return Math.min(3, current + 1) as 0 | 1 | 2 | 3;
  if (recent.every((score) => score < 50)) return Math.max(0, current - 1) as 0 | 1 | 2 | 3;
  return current;
}

export function nextReviewDate(lastReview: Date, stage: 0 | 1 | 2, score: number): { dueAt: Date; stage: 0 | 1 | 2 } {
  const days = score >= 70 ? ([1, 3, 7] as const)[stage] : 1;
  const nextStage = score >= 70 ? Math.min(2, stage + 1) as 0 | 1 | 2 : 0;
  const dueAt = new Date(lastReview);
  dueAt.setUTCDate(dueAt.getUTCDate() + days);
  return { dueAt, stage: nextStage };
}
