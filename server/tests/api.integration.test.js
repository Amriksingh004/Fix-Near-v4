import request from 'supertest';
import { createApp } from '../src/app.js';
import { ISSUE_STATUSES, ROLES } from '../src/config/constants.js';
import { Issue } from '../src/models/Issue.js';
import { Notification } from '../src/models/Notification.js';
import { runSLACheck } from '../src/services/slaService.js';
import { seedDatabase } from '../src/utils/seed.js';
import { setupTestMongo, teardownTestMongo } from './mongoHelper.js';

let app;
let seeded;
let citizenToken;
let workerToken;
let deptAdminToken;
let municipalToken;
let superAdminToken;

async function loginAs(email, password = 'Password@123') {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data;
}

describe('FixNear Full-Stack REST API Integration Tests', () => {
  beforeAll(async () => {
    await setupTestMongo();
    app = createApp();
    seeded = await seedDatabase();

    citizenToken = (await loginAs('citizen@fixnear.local')).accessToken;
    workerToken = (await loginAs('worker@fixnear.local')).accessToken;
    deptAdminToken = (await loginAs('deptadmin@fixnear.local')).accessToken;
    municipalToken = (await loginAs('municipal@fixnear.local')).accessToken;
    superAdminToken = (await loginAs('superadmin@fixnear.local')).accessToken;
  });

  afterAll(async () => {
    await teardownTestMongo();
  });

  test('1. Registration, login, refresh token, and password reset flow', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'New Citizen',
      email: 'newcitizen@test.local',
      password: 'Password@123',
      phone: '9999999999',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe(ROLES.CITIZEN);
    expect(reg.body.data.user.passwordHash).toBeUndefined();

    const ref = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: reg.body.data.refreshToken });
    expect(ref.status).toBe(200);
    expect(ref.body.data.accessToken).toBeTruthy();

    const forgot = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'newcitizen@test.local' });
    expect(forgot.status).toBe(200);
    expect(forgot.body.data.resetToken).toBeTruthy();

    const reset = await request(app).post('/api/auth/reset-password').send({
      token: forgot.body.data.resetToken,
      password: 'NewPassword@123',
    });
    expect(reset.status).toBe(200);

    const loginNew = await request(app).post('/api/auth/login').send({
      email: 'newcitizen@test.local',
      password: 'NewPassword@123',
    });
    expect(loginNew.status).toBe(200);
  });

  test('2. Role-based permissions enforcement across roles', async () => {
    const citizenTryAdmin = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${citizenToken}`);
    expect(citizenTryAdmin.status).toBe(403);

    const deptTryPriorityConfig = await request(app)
      .put('/api/priority-config')
      .set('Authorization', `Bearer ${deptAdminToken}`)
      .send({ weights: { severity: 40, supportingReports: 25, locationRisk: 20, issueAge: 15 } });
    expect(deptTryPriorityConfig.status).toBe(403);
  });

  test('3. End-to-end Issue Lifecycle: Create -> Verify -> Assign Worker -> Accept -> Progress -> Complete -> Citizen Verify -> Reopen', async () => {
    // Citizen creates issue
    const createRes = await request(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Collapsed storm drain cover near 5th Avenue',
        description: 'Open drain poses extreme danger to pedestrians and vehicles near the school.',
        category: 'Roads and potholes',
        severity: 'HIGH',
        latitude: 12.9721,
        longitude: 77.5951,
        address: '5th Avenue, Central Ward',
      });
    expect(createRes.status).toBe(201);
    const issueId = createRes.body.data.issue._id;
    expect(createRes.body.data.issue.status).toBe(ISSUE_STATUSES.SUBMITTED);

    // Department Admin verifies
    const verifyRes = await request(app)
      .post(`/api/issues/${issueId}/verify`)
      .set('Authorization', `Bearer ${deptAdminToken}`)
      .send({ approved: true, remarks: 'Confirmed hazard' });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.issue.status).toBe(ISSUE_STATUSES.VERIFIED);

    // Field worker cannot close issue directly
    const workerCloseAttempt = await request(app)
      .post(`/api/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ status: ISSUE_STATUSES.CLOSED });
    expect(workerCloseAttempt.status).toBe(403);

    // Department Admin assigns task to Field Worker
    const assignRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${deptAdminToken}`)
      .send({
        issueId,
        assignedTo: String(seeded.users[ROLES.FIELD_WORKER]._id),
        instructions: 'Replace precast slab cover immediately.',
      });
    expect(assignRes.status).toBe(201);
    const taskId = assignRes.body.data.task._id;

    // Field worker accepts, updates progress, and completes task
    const acceptRes = await request(app)
      .post(`/api/tasks/${taskId}/accept`)
      .set('Authorization', `Bearer ${workerToken}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.task.status).toBe('ACCEPTED');

    const progressRes = await request(app)
      .patch(`/api/tasks/${taskId}/progress`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ message: 'Site secured and old frame removed', progressPercent: 60 });
    expect(progressRes.status).toBe(200);
    expect(progressRes.body.data.task.status).toBe('IN_PROGRESS');

    const completeRes = await request(app)
      .post(`/api/tasks/${taskId}/complete`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ repairRemarks: 'Installed new reinforced drain cover.' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.issue.status).toBe(ISSUE_STATUSES.CITIZEN_VERIFICATION);

    // Citizen verifies and closes
    const citizenVerifyRes = await request(app)
      .post(`/api/issues/${issueId}/citizen-verify`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ satisfied: true, remarks: 'Looks solid, thank you!' });
    expect(citizenVerifyRes.status).toBe(200);
    expect(citizenVerifyRes.body.data.issue.status).toBe(ISSUE_STATUSES.CLOSED);

    // Citizen can reopen if problem recurs
    const reopenRes = await request(app)
      .post(`/api/issues/${issueId}/reopen`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ reason: 'Slab cracked again after heavy truck passed' });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.issue.status).toBe(ISSUE_STATUSES.REOPENED);
  });

  test('4. Duplicate detection, admin linking, geospatial nearby query, voting & comments', async () => {
    const first = await request(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Broken streetlight near Metro Pillar 14',
        description: 'Streetlight pole near Metro Pillar 14 has been completely dark for a week.',
        category: 'Streetlights',
        severity: 'MEDIUM',
        latitude: 12.9801,
        longitude: 77.6001,
      });
    expect(first.status).toBe(201);
    const parentId = first.body.data.issue._id;

    // Submit near-identical duplicate report
    const second = await request(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Broken streetlight near Metro Pillar 14',
        description: 'Streetlight pole near Metro Pillar 14 has been completely dark for a week.',
        category: 'Streetlights',
        severity: 'MEDIUM',
        latitude: 12.98015,
        longitude: 77.60015,
      });
    expect(second.status).toBe(201);
    expect(second.body.data.issue.highestDuplicateScore).toBeGreaterThanOrEqual(85);
    expect(second.body.data.issue.duplicateCandidates.length).toBeGreaterThan(0);

    // Admin links duplicate to parent (never auto-merged)
    const linkRes = await request(app)
      .post(`/api/issues/${second.body.data.issue._id}/duplicates/link`)
      .set('Authorization', `Bearer ${municipalToken}`)
      .send({ parentIssueId: parentId });
    expect(linkRes.status).toBe(200);
    expect(linkRes.body.data.parentIssue.reportCount).toBe(2);

    // Geospatial nearby query
    const nearbyRes = await request(app).get('/api/issues/nearby?lat=12.9801&lng=77.6001&radius=1000');
    expect(nearbyRes.status).toBe(200);
    expect(nearbyRes.body.data.issues.length).toBeGreaterThan(0);

    // Voting updates voteCount & recalculates priority
    const voteRes = await request(app)
      .post(`/api/issues/${parentId}/vote`)
      .set('Authorization', `Bearer ${municipalToken}`);
    expect(voteRes.status).toBe(200);
    expect(voteRes.body.data.voteCount).toBe(1);

    // Comments
    const commentRes = await request(app)
      .post(`/api/issues/${parentId}/comments`)
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ content: 'Very dark at night, needs urgent bulb replacement.' });
    expect(commentRes.status).toBe(201);
  });

  test('5. SLA warning & breach detection without duplicate alerts + notifications + public transparency', async () => {
    const created = await request(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Burst water main on Residency Road',
        description: 'High-pressure water gushing onto roadway causing severe flooding.',
        category: 'Water leakage',
        severity: 'CRITICAL',
        latitude: 12.971,
        longitude: 77.599,
      });
    expect(created.status).toBe(201);
    const issueId = created.body.data.issue._id;

    // Simulate 85% elapsed SLA window -> Warning
    const issue = await Issue.findById(issueId);
    const startMs = Date.now() - 10 * 60 * 60 * 1000;
    await Issue.collection.updateOne(
      { _id: issue._id },
      {
        $set: {
          createdAt: new Date(startMs),
          slaDeadline: new Date(Date.now() + 1 * 60 * 60 * 1000),
        },
      }
    );

    const warnRun1 = await runSLACheck(new Date());
    expect(warnRun1.warningsTriggered).toBeGreaterThanOrEqual(1);

    // Running again should NOT trigger duplicate warning
    const warnCountBefore = await Notification.countDocuments({ issue: issueId, type: 'SLA_WARNING' });
    await runSLACheck(new Date());
    const warnCountAfter = await Notification.countDocuments({ issue: issueId, type: 'SLA_WARNING' });
    expect(warnCountAfter).toBe(warnCountBefore);

    // Simulate past SLA deadline -> Breach
    await Issue.findByIdAndUpdate(issueId, {
      slaDeadline: new Date(Date.now() - 60 * 1000),
    });
    const breachRun1 = await runSLACheck(new Date());
    expect(breachRun1.breachesTriggered).toBeGreaterThanOrEqual(1);

    const breachCountBefore = await Notification.countDocuments({ issue: issueId, type: 'SLA_BREACHED' });
    await runSLACheck(new Date());
    const breachCountAfter = await Notification.countDocuments({ issue: issueId, type: 'SLA_BREACHED' });
    expect(breachCountAfter).toBe(breachCountBefore);

    // Notifications list & mark all read
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${municipalToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.notifications.length).toBeGreaterThan(0);

    const readAllRes = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${municipalToken}`);
    expect(readAllRes.status).toBe(200);

    // Public transparency dashboard omits private citizen info and allows production EC2 CORS origin
    const pubRes = await request(app)
      .get('/api/analytics/public')
      .set('Origin', 'http://18.234.31.235:5173');
    expect(pubRes.status).toBe(200);
    expect(pubRes.headers['content-type']).toMatch(/application\/json/);
    expect(pubRes.headers['access-control-allow-origin']).toBe('http://18.234.31.235:5173');
    expect(pubRes.headers['access-control-allow-credentials']).toBe('true');
    expect(pubRes.body.data.summary.total).toBeGreaterThan(0);
    for (const item of pubRes.body.data.mapIssues) {
      expect(item.reportedBy).toBeUndefined();
    }

    // Super Admin account deactivation enforcement
    const citizenId = String(seeded.users[ROLES.CITIZEN]._id);
    const deactivateRes = await request(app)
      .patch(`/api/users/${citizenId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);

    const blockedLogin = await request(app).post('/api/auth/login').send({
      email: 'citizen@fixnear.local',
      password: 'Password@123',
    });
    expect(blockedLogin.status).toBe(403);
  });
});
