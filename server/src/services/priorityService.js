import {
  CATEGORY_RISK_DEFAULTS,
  PRIORITY_LEVELS,
  SEVERITY_SCORES,
} from '../config/constants.js';
import { IssueCategory } from '../models/IssueCategory.js';
import { PriorityConfiguration } from '../models/PriorityConfiguration.js';
import { Ward } from '../models/Ward.js';

export async function getPriorityConfig() {
  let config = await PriorityConfiguration.findOne({ key: 'default' });
  if (!config) {
    config = await PriorityConfiguration.create({ key: 'default' });
  }
  return config;
}

export async function computeLocationRiskScore({ category, wardId, explicitRiskScore }) {
  if (typeof explicitRiskScore === 'number' && !Number.isNaN(explicitRiskScore)) {
    return Math.min(100, Math.max(0, explicitRiskScore));
  }

  let baseRisk = CATEGORY_RISK_DEFAULTS[category] ?? 50;
  const categoryDoc = await IssueCategory.findOne({ name: category });
  if (categoryDoc && typeof categoryDoc.baseRiskScore === 'number') {
    baseRisk = categoryDoc.baseRiskScore;
  }

  let multiplier = 1.0;
  if (wardId) {
    const wardDoc = await Ward.findById(wardId).select('riskMultiplier');
    if (wardDoc && typeof wardDoc.riskMultiplier === 'number') {
      multiplier = wardDoc.riskMultiplier;
    }
  }

  return Math.min(100, Math.round(baseRisk * multiplier));
}

export function calculatePriorityMetrics({
  severity = PRIORITY_LEVELS.MEDIUM,
  reportCount = 1,
  voteCount = 0,
  locationRiskScore = 50,
  createdAt = new Date(),
  config,
}) {
  const weights = config?.weights || {
    severity: 40,
    supportingReports: 25,
    locationRisk: 20,
    issueAge: 15,
  };
  const thresholds = config?.thresholds || {
    critical: 75,
    high: 55,
    medium: 35,
  };
  const maxReports = config?.maxReportsForFullScore || 10;
  const maxAgeHours = config?.maxAgeHoursForFullScore || 168;

  const weightSum =
    weights.severity + weights.supportingReports + weights.locationRisk + weights.issueAge || 100;

  // 1. Issue severity (0-100)
  const severityRaw = SEVERITY_SCORES[severity] ?? SEVERITY_SCORES.MEDIUM;

  // 2. Supporting reports + upvotes (0-100)
  const totalSupport = Math.max(1, Number(reportCount) || 1) + Math.max(0, Number(voteCount) || 0) * 0.5;
  const reportsRaw = Math.min(100, (totalSupport / maxReports) * 100);

  // 3. Location risk (0-100)
  const locationRiskRaw = Math.min(100, Math.max(0, Number(locationRiskScore) || 50));

  // 4. Issue age in hours (0-100)
  const ageHours = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60));
  const ageRaw = Math.min(100, (ageHours / maxAgeHours) * 100);

  const severityComponent = (severityRaw * weights.severity) / weightSum;
  const reportsComponent = (reportsRaw * weights.supportingReports) / weightSum;
  const locationRiskComponent = (locationRiskRaw * weights.locationRisk) / weightSum;
  const ageComponent = (ageRaw * weights.issueAge) / weightSum;

  const priorityScore = Math.round(
    Math.min(100, severityComponent + reportsComponent + locationRiskComponent + ageComponent) * 100
  ) / 100;

  let priority = PRIORITY_LEVELS.LOW;
  if (priorityScore >= thresholds.critical) {
    priority = PRIORITY_LEVELS.CRITICAL;
  } else if (priorityScore >= thresholds.high) {
    priority = PRIORITY_LEVELS.HIGH;
  } else if (priorityScore >= thresholds.medium) {
    priority = PRIORITY_LEVELS.MEDIUM;
  }

  return {
    priority,
    priorityScore,
    priorityBreakdown: {
      severityComponent: Math.round(severityComponent * 100) / 100,
      reportsComponent: Math.round(reportsComponent * 100) / 100,
      locationRiskComponent: Math.round(locationRiskComponent * 100) / 100,
      ageComponent: Math.round(ageComponent * 100) / 100,
    },
  };
}

export async function recalculateIssuePriority(issue, { save = true } = {}) {
  const config = await getPriorityConfig();
  const metrics = calculatePriorityMetrics({
    severity: issue.severity,
    reportCount: issue.reportCount,
    voteCount: issue.voteCount,
    locationRiskScore: issue.locationRiskScore,
    createdAt: issue.createdAt || new Date(),
    config,
  });

  issue.priority = metrics.priority;
  issue.priorityScore = metrics.priorityScore;
  issue.priorityBreakdown = metrics.priorityBreakdown;

  if (save) {
    await issue.save();
  }
  return metrics;
}
