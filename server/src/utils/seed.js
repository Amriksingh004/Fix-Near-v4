import bcrypt from 'bcrypt';
import { connectDB, disconnectDB } from '../config/db.js';
import {
  CATEGORY_RISK_DEFAULTS,
  ISSUE_CATEGORIES,
  ISSUE_STATUSES,
  PRIORITY_LEVELS,
  ROLES,
} from '../config/constants.js';
import { Department } from '../models/Department.js';
import { Issue } from '../models/Issue.js';
import { IssueCategory } from '../models/IssueCategory.js';
import { IssueHistory } from '../models/IssueHistory.js';
import { IssueReport } from '../models/IssueReport.js';
import { PriorityConfiguration } from '../models/PriorityConfiguration.js';
import { SLAConfiguration } from '../models/SLAConfiguration.js';
import { User } from '../models/User.js';
import { Ward } from '../models/Ward.js';
import { calculatePriorityMetrics, getPriorityConfig } from '../services/priorityService.js';
import { applySLAToIssue } from '../services/slaService.js';

export async function seedDatabase() {
  const deptSpecs = [
    {
      name: 'Roads & Public Works',
      code: 'RPW',
      description: 'Maintains roads, potholes, pavements, and public structures.',
      categories: ['Roads and potholes', 'Public property damage', 'Other civic issues'],
      contactEmail: 'roads@fixnear.gov',
    },
    {
      name: 'Sanitation & Waste Management',
      code: 'SWM',
      description: 'Handles garbage collection, street sweeping, and sanitation.',
      categories: ['Garbage and sanitation'],
      contactEmail: 'sanitation@fixnear.gov',
    },
    {
      name: 'Water & Drainage Authority',
      code: 'WDA',
      description: 'Manages water supply pipelines, leakages, and sewage drainage.',
      categories: ['Water leakage', 'Drainage and sewage'],
      contactEmail: 'water@fixnear.gov',
    },
    {
      name: 'Electrical & Streetlighting',
      code: 'ESL',
      description: 'Maintains municipal streetlights and public electrical poles.',
      categories: ['Streetlights', 'Electricity infrastructure'],
      contactEmail: 'electrical@fixnear.gov',
    },
  ];

  const departments = {};
  for (const spec of deptSpecs) {
    let dept = await Department.findOne({ code: spec.code });
    if (!dept) {
      dept = await Department.create(spec);
    }
    departments[spec.code] = dept;
  }

  const wardSpecs = [
    { name: 'Ward 1 - Central', code: 'W1', zone: 'Central', population: 48000, riskMultiplier: 1.2, coordinates: [77.5946, 12.9716] },
    { name: 'Ward 2 - North', code: 'W2', zone: 'North', population: 39000, riskMultiplier: 1.0, coordinates: [77.598, 12.995] },
    { name: 'Ward 3 - East', code: 'W3', zone: 'East', population: 52000, riskMultiplier: 1.1, coordinates: [77.63, 12.975] },
    { name: 'Ward 4 - South', code: 'W4', zone: 'South', population: 41000, riskMultiplier: 0.95, coordinates: [77.585, 12.945] },
  ];

  const wards = {};
  for (const w of wardSpecs) {
    let ward = await Ward.findOne({ code: w.code });
    if (!ward) {
      ward = await Ward.create({
        name: w.name,
        code: w.code,
        zone: w.zone,
        population: w.population,
        riskMultiplier: w.riskMultiplier,
        centerLocation: { type: 'Point', coordinates: w.coordinates },
      });
    }
    wards[w.code] = ward;
  }

  const categoryDeptMap = {
    'Roads and potholes': departments.RPW._id,
    'Public property damage': departments.RPW._id,
    'Other civic issues': departments.RPW._id,
    'Garbage and sanitation': departments.SWM._id,
    'Water leakage': departments.WDA._id,
    'Drainage and sewage': departments.WDA._id,
    Streetlights: departments.ESL._id,
    'Electricity infrastructure': departments.ESL._id,
  };

  for (const catName of ISSUE_CATEGORIES) {
    const slug = catName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await IssueCategory.findOneAndUpdate(
      { slug },
      {
        name: catName,
        slug,
        defaultDepartment: categoryDeptMap[catName] || null,
        baseRiskScore: CATEGORY_RISK_DEFAULTS[catName] || 50,
        isActive: true,
      },
      { upsert: true, new: true }
    );
  }

  const defaultSLAs = [
    { priority: PRIORITY_LEVELS.CRITICAL, responseHours: 2, resolutionHours: 12, warningThresholdPercent: 75 },
    { priority: PRIORITY_LEVELS.HIGH, responseHours: 4, resolutionHours: 24, warningThresholdPercent: 80 },
    { priority: PRIORITY_LEVELS.MEDIUM, responseHours: 12, resolutionHours: 72, warningThresholdPercent: 80 },
    { priority: PRIORITY_LEVELS.LOW, responseHours: 24, resolutionHours: 120, warningThresholdPercent: 85 },
  ];

  for (const sla of defaultSLAs) {
    await SLAConfiguration.findOneAndUpdate(
      { department: null, priority: sla.priority },
      { name: `Global ${sla.priority} SLA`, department: null, ...sla, isActive: true },
      { upsert: true, new: true }
    );
  }

  await PriorityConfiguration.findOneAndUpdate(
    { key: 'default' },
    {
      key: 'default',
      weights: { severity: 40, supportingReports: 25, locationRisk: 20, issueAge: 15 },
      thresholds: { critical: 75, high: 55, medium: 35 },
    },
    { upsert: true, new: true }
  );

  const passwordHash = await bcrypt.hash('Password@123', 10);
  const demoUsers = [
    { name: 'Aarav Citizen', email: 'citizen@fixnear.local', role: ROLES.CITIZEN, ward: wards.W1._id },
    { name: 'Rohan Field Worker', email: 'worker@fixnear.local', role: ROLES.FIELD_WORKER, department: departments.RPW._id, ward: wards.W1._id },
    { name: 'Meera Dept Admin', email: 'deptadmin@fixnear.local', role: ROLES.DEPARTMENT_ADMIN, department: departments.RPW._id },
    { name: 'Vikram Municipal Admin', email: 'municipal@fixnear.local', role: ROLES.MUNICIPAL_ADMIN },
    { name: 'Ananya Super Admin', email: 'superadmin@fixnear.local', role: ROLES.SUPER_ADMIN },
  ];

  const users = {};
  for (const u of demoUsers) {
    let existing = await User.findOne({ email: u.email });
    if (!existing) {
      existing = await User.create({ ...u, passwordHash, isActive: true });
    }
    users[u.role] = existing;
  }

  const issueCount = await Issue.countDocuments();
  if (issueCount === 0) {
    const config = await getPriorityConfig();
    const samples = [
      {
        issueCode: 'FN-2026-00001',
        title: 'Deep pothole near Central Bus Junction',
        description: 'Large pothole causing two-wheeler accidents and traffic congestion during peak hours.',
        category: 'Roads and potholes',
        severity: 'HIGH',
        status: ISSUE_STATUSES.IN_PROGRESS,
        coordinates: [77.5948, 12.9718],
        address: 'MG Road Junction, Central Ward',
        ward: wards.W1._id,
        assignedDepartment: departments.RPW._id,
        assignedWorker: users[ROLES.FIELD_WORKER]._id,
        voteCount: 6,
        reportCount: 3,
      },
      {
        issueCode: 'FN-2026-00002',
        title: 'Main water pipeline leakage flooding street',
        description: 'Continuous clean water leakage from underground supply valve near 4th Cross.',
        category: 'Water leakage',
        severity: 'CRITICAL',
        status: ISSUE_STATUSES.VERIFIED,
        coordinates: [77.599, 12.994],
        address: '4th Cross, North Ward',
        ward: wards.W2._id,
        assignedDepartment: departments.WDA._id,
        voteCount: 9,
        reportCount: 4,
      },
      {
        issueCode: 'FN-2026-00003',
        title: 'Streetlights non-functional along Park Avenue',
        description: 'Six consecutive LED streetlamp poles are dark after sunset creating safety hazard.',
        category: 'Streetlights',
        severity: 'MEDIUM',
        status: ISSUE_STATUSES.CLOSED,
        coordinates: [77.629, 12.974],
        address: 'Park Avenue, East Ward',
        ward: wards.W3._id,
        assignedDepartment: departments.ESL._id,
        resolvedAt: new Date(Date.now() - 6 * 60 * 60 * 1000),
        closedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        slaStatus: 'MET',
        voteCount: 4,
        reportCount: 1,
      },
      {
        issueCode: 'FN-2026-00004',
        title: 'Overflowing garbage collection bin at South Market',
        description: 'Waste bin has not been cleared for three days and is blocking pedestrian walkway.',
        category: 'Garbage and sanitation',
        severity: 'HIGH',
        status: ISSUE_STATUSES.SUBMITTED,
        coordinates: [77.586, 12.946],
        address: 'South Market Square, South Ward',
        ward: wards.W4._id,
        assignedDepartment: departments.SWM._id,
        voteCount: 2,
        reportCount: 1,
      },
    ];

    for (const s of samples) {
      const metrics = calculatePriorityMetrics({
        severity: s.severity,
        reportCount: s.reportCount,
        voteCount: s.voteCount,
        locationRiskScore: CATEGORY_RISK_DEFAULTS[s.category] || 60,
        createdAt: new Date(Date.now() - 18 * 60 * 60 * 1000),
        config,
      });

      const issue = new Issue({
        ...s,
        reportedBy: users[ROLES.CITIZEN]._id,
        location: { type: 'Point', coordinates: s.coordinates },
        locationRiskScore: CATEGORY_RISK_DEFAULTS[s.category] || 60,
        priority: metrics.priority,
        priorityScore: metrics.priorityScore,
        priorityBreakdown: metrics.priorityBreakdown,
      });
      await applySLAToIssue(issue, { save: false });
      await issue.save();

      await IssueReport.create({
        issue: issue._id,
        reporter: users[ROLES.CITIZEN]._id,
        title: issue.title,
        description: issue.description,
        category: issue.category,
        location: issue.location,
        address: issue.address,
        isPrimary: true,
      });

      await IssueHistory.create({
        issue: issue._id,
        actor: users[ROLES.CITIZEN]._id,
        actorRole: ROLES.CITIZEN,
        action: 'ISSUE_CREATED',
        toStatus: issue.status,
        remarks: 'Seeded issue record',
      });
    }
  }

  return { departments, wards, users };
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  connectDB()
    .then(() => seedDatabase())
    .then(() => {
      console.log('FixNear database seeded successfully');
      return disconnectDB();
    })
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}
