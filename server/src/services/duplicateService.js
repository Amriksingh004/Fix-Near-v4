import { DUPLICATE_CLASSIFICATION, ISSUE_STATUSES } from '../config/constants.js';
import { Issue } from '../models/Issue.js';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to',
  'for', 'of', 'with', 'near', 'by', 'this', 'that', 'it', 'there', 'has', 'have', 'been',
]);

export function haversineDistanceMeters([lng1, lat1], [lng2, lat2]) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function tokenize(text = '') {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

export function computeTextSimilarity(textA = '', textB = '') {
  const tokensA = new Set(tokenize(textA));
  const tokensB = new Set(tokenize(textB));
  if (tokensA.size === 0 && tokensB.size === 0) return 100;
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  const jaccard = union === 0 ? 0 : intersection / union;

  // Also compare character bigrams for partial word matches (e.g. pothole / potholes)
  const bigrams = (str) => {
    const clean = str.toLowerCase().replace(/\s+/g, ' ').trim();
    const set = new Set();
    for (let i = 0; i < clean.length - 1; i += 1) {
      set.add(clean.slice(i, i + 2));
    }
    return set;
  };
  const bA = bigrams(textA);
  const bB = bigrams(textB);
  let bInter = 0;
  for (const bg of bA) {
    if (bB.has(bg)) bInter += 1;
  }
  const dice = bA.size + bB.size === 0 ? 0 : (2 * bInter) / (bA.size + bB.size);

  return Math.round(((jaccard * 0.65 + dice * 0.35) * 100) * 100) / 100;
}

export function scoreDuplicatePair({
  coordinatesA,
  categoryA,
  textA,
  createdAtA = new Date(),
  coordinatesB,
  categoryB,
  textB,
  createdAtB = new Date(),
  maxDistanceMeters = 500,
  maxWindowHours = 720, // 30 days
}) {
  const distanceMeters = haversineDistanceMeters(coordinatesA, coordinatesB);
  const locationScore = Math.max(0, 1 - distanceMeters / maxDistanceMeters) * 100;

  const categoryScore =
    categoryA.trim().toLowerCase() === categoryB.trim().toLowerCase() ? 100 : 0;

  const descriptionScore = computeTextSimilarity(textA, textB);

  const diffHours =
    Math.abs(new Date(createdAtA).getTime() - new Date(createdAtB).getTime()) / (1000 * 60 * 60);
  const timeScore = Math.max(0, 1 - diffHours / maxWindowHours) * 100;

  // Weights: Location 40%, Category 25%, Description 25%, Time 10%
  const score =
    Math.round(
      (locationScore * 0.4 +
        categoryScore * 0.25 +
        descriptionScore * 0.25 +
        timeScore * 0.1) *
        100
    ) / 100;

  let classification = DUPLICATE_CLASSIFICATION.SEPARATE;
  if (score >= 85) {
    classification = DUPLICATE_CLASSIFICATION.STRONG_DUPLICATE;
  } else if (score >= 60) {
    classification = DUPLICATE_CLASSIFICATION.ADMIN_REVIEW;
  }

  return {
    score,
    distanceMeters: Math.round(distanceMeters),
    locationScore: Math.round(locationScore * 100) / 100,
    categoryScore,
    descriptionScore: Math.round(descriptionScore * 100) / 100,
    timeScore: Math.round(timeScore * 100) / 100,
    classification,
  };
}

export async function detectDuplicateCandidates({
  excludeIssueId = null,
  coordinates,
  category,
  title,
  description,
  createdAt = new Date(),
  maxDistanceMeters = 500,
}) {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const query = {
    location: {
      $nearSphere: {
        $geometry: {
          type: 'Point',
          coordinates,
        },
        $maxDistance: maxDistanceMeters,
      },
    },
    status: { $nin: [ISSUE_STATUSES.REJECTED, ISSUE_STATUSES.CLOSED] },
    linkedParentIssue: null,
    createdAt: { $gte: thirtyDaysAgo },
  };

  if (excludeIssueId) {
    query._id = { $ne: excludeIssueId };
  }

  const nearbyIssues = await Issue.find(query).limit(25);
  const incomingText = `${title} ${description}`;

  const candidates = [];
  for (const existing of nearbyIssues) {
    const existingText = `${existing.title} ${existing.description}`;
    const result = scoreDuplicatePair({
      coordinatesA: coordinates,
      categoryA: category,
      textA: incomingText,
      createdAtA: createdAt,
      coordinatesB: existing.location.coordinates,
      categoryB: existing.category,
      textB: existingText,
      createdAtB: existing.createdAt,
      maxDistanceMeters,
    });

    if (result.score >= 60) {
      candidates.push({
        candidateIssue: existing._id,
        score: result.score,
        locationScore: result.locationScore,
        categoryScore: result.categoryScore,
        descriptionScore: result.descriptionScore,
        timeScore: result.timeScore,
        classification: result.classification,
        reviewStatus: 'PENDING',
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const highestScore = candidates[0]?.score || 0;
  let classification = DUPLICATE_CLASSIFICATION.SEPARATE;
  if (highestScore >= 85) {
    classification = DUPLICATE_CLASSIFICATION.STRONG_DUPLICATE;
  } else if (highestScore >= 60) {
    classification = DUPLICATE_CLASSIFICATION.ADMIN_REVIEW;
  }

  return {
    classification,
    highestScore,
    candidates,
  };
}
