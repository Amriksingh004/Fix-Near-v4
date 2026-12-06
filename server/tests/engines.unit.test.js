import { DUPLICATE_CLASSIFICATION, ISSUE_STATUSES, PRIORITY_LEVELS } from '../src/config/constants.js';
import { scoreDuplicatePair } from '../src/services/duplicateService.js';
import { assertValidTransition } from '../src/services/issueService.js';
import { calculatePriorityMetrics } from '../src/services/priorityService.js';

describe('Smart Duplicate Detection & Priority Engine Unit Tests', () => {
  test('classifies identical nearby recent issue as STRONG_DUPLICATE (>=85%)', () => {
    const now = new Date();
    const res = scoreDuplicatePair({
      coordinatesA: [77.5946, 12.9716],
      categoryA: 'Roads and potholes',
      textA: 'Deep pothole near Central Bus Junction causing traffic jam',
      createdAtA: now,
      coordinatesB: [77.5947, 12.9716],
      categoryB: 'Roads and potholes',
      textB: 'Deep pothole near Central Bus Junction causing traffic jam',
      createdAtB: now,
    });

    expect(res.score).toBeGreaterThanOrEqual(85);
    expect(res.classification).toBe(DUPLICATE_CLASSIFICATION.STRONG_DUPLICATE);
  });

  test('classifies moderately similar nearby issue as ADMIN_REVIEW (60-84%)', () => {
    const now = new Date();
    const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
    const res = scoreDuplicatePair({
      coordinatesA: [77.5946, 12.9716],
      categoryA: 'Water leakage',
      textA: 'Broken water pipe flooding street corner near market',
      createdAtA: now,
      coordinatesB: [77.5955, 12.972],
      categoryB: 'Water leakage',
      textB: 'Water pipeline leak on main road',
      createdAtB: fiveDaysAgo,
    });

    expect(res.score).toBeGreaterThanOrEqual(60);
    expect(res.score).toBeLessThan(85);
    expect(res.classification).toBe(DUPLICATE_CLASSIFICATION.ADMIN_REVIEW);
  });

  test('classifies distant different-category issue as SEPARATE (<60%)', () => {
    const now = new Date();
    const res = scoreDuplicatePair({
      coordinatesA: [77.5946, 12.9716],
      categoryA: 'Streetlights',
      textA: 'Streetlight pole not glowing at night',
      createdAtA: now,
      coordinatesB: [77.61, 12.99],
      categoryB: 'Garbage and sanitation',
      textB: 'Overflowing waste bin behind school',
      createdAtB: now,
    });

    expect(res.score).toBeLessThan(60);
    expect(res.classification).toBe(DUPLICATE_CLASSIFICATION.SEPARATE);
  });

  test('calculates priority using 40/25/20/15 weights across CRITICAL/HIGH/MEDIUM/LOW', () => {
    const oldDate = new Date(Date.now() - 168 * 60 * 60 * 1000);
    const critical = calculatePriorityMetrics({
      severity: 'CRITICAL',
      reportCount: 10,
      voteCount: 5,
      locationRiskScore: 95,
      createdAt: oldDate,
    });
    expect(critical.priority).toBe(PRIORITY_LEVELS.CRITICAL);
    expect(critical.priorityScore).toBeGreaterThanOrEqual(75);

    const low = calculatePriorityMetrics({
      severity: 'LOW',
      reportCount: 1,
      voteCount: 0,
      locationRiskScore: 20,
      createdAt: new Date(),
    });
    expect(low.priority).toBe(PRIORITY_LEVELS.LOW);
    expect(low.priorityScore).toBeLessThan(35);
  });

  test('validates allowed and disallowed issue status transitions', () => {
    expect(() =>
      assertValidTransition(ISSUE_STATUSES.SUBMITTED, ISSUE_STATUSES.VERIFIED)
    ).not.toThrow();
    expect(() =>
      assertValidTransition(ISSUE_STATUSES.SUBMITTED, ISSUE_STATUSES.CLOSED)
    ).toThrow();
  });
});
