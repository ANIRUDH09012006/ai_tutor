import { describe, expect, it } from 'vitest';
import { applyCheckpoint, masteryFromAttempts, nextDifficulty, nextReviewDate, overallProgress } from '@/domain/progress';

const topic = { theory: 'IN_PROGRESS' as const, validPracticeCount: 1, practiceTarget: 3, mastery: null, demonstrated: false };

describe('deterministic learning rules', () => {
  it('stops without advancing after an eligible STOP', () => {
    const result = applyCheckpoint({ action: 'STOP', progress: topic, coverageEligible: true, now: new Date('2026-12-13T00:00:00Z') });
    expect(result.advance).toBe(false);
    expect(result.progress.theory).toBe('COMPLETED');
    expect(result.message).toBe('PROGRESS_SAVED');
  });
  it('cannot certify theory from a bare yes when coverage is unresolved', () => {
    const result = applyCheckpoint({ action: 'NEXT', progress: topic, coverageEligible: false });
    expect(result.advance).toBe(false);
    expect(result.progress.theory).toBe('IN_PROGRESS');
  });
  it('calculates theory and practice as equal halves', () => {
    expect(overallProgress([{ ...topic, theory: 'COMPLETED', validPracticeCount: 3, practiceTarget: 3 }, topic])).toBe(50);
  });
  it('uses bounded EWMA mastery', () => {
    expect(masteryFromAttempts(null, 0)).toBeCloseTo(0.35);
    expect(masteryFromAttempts(0.8, 100)).toBeCloseTo(0.86);
  });
  it('adapts only after two consecutive outcomes', () => {
    expect(nextDifficulty(1, [90])).toBe(1);
    expect(nextDifficulty(1, [90, 85])).toBe(2);
    expect(nextDifficulty(1, [45, 30])).toBe(0);
  });
  it('schedules 1, 3, then 7 day review stages and resets after failure', () => {
    const start = new Date('2026-12-13T12:00:00Z');
    expect(nextReviewDate(start, 0, 80).dueAt.toISOString()).toBe('2026-12-14T12:00:00.000Z');
    expect(nextReviewDate(start, 1, 80).dueAt.toISOString()).toBe('2026-12-16T12:00:00.000Z');
    expect(nextReviewDate(start, 2, 80).dueAt.toISOString()).toBe('2026-12-20T12:00:00.000Z');
    expect(nextReviewDate(start, 2, 30).stage).toBe(0);
  });
});
