import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { app } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Incident } from '../src/models/Incident.js';
import { IncidentHistory } from '../src/models/IncidentHistory.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

let mongo: MongoMemoryServer;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Incident.deleteMany({}), IncidentHistory.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe('CORS configuration', () => {
  it('allows the Vite fallback port', async () => {
    const response = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'http://localhost:5174')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5174');
  });
});

describe('authentication API', () => {
  it('changes a password only after checking the current password', async () => {
    const registered = await request(app).post('/api/auth/register').send({
      name: 'Password Student', email: 'password@campus.ac.uk', password: 'Password123!'
    });

    const invalid = await request(app).patch('/api/auth/password')
      .set('Authorization', `Bearer ${registered.body.token}`)
      .send({ currentPassword: 'wrong-password', newPassword: 'NewPassword456!' });
    expect(invalid.status).toBe(400);

    const changed = await request(app).patch('/api/auth/password')
      .set('Authorization', `Bearer ${registered.body.token}`)
      .send({ currentPassword: 'Password123!', newPassword: 'NewPassword456!' });
    expect(changed.status).toBe(200);
    const login = await request(app).post('/api/auth/login')
      .send({ email: 'password@campus.ac.uk', password: 'NewPassword456!' });
    expect(login.status).toBe(200);
  });

  it('rejects blank profile names and trims valid updates', async () => {
    const registered = await request(app).post('/api/auth/register').send({
      name: 'Profile Student', email: 'profile@campus.ac.uk', password: 'Password123!'
    });

    const invalid = await request(app).patch('/api/auth/profile')
      .set('Authorization', `Bearer ${registered.body.token}`)
      .send({ name: '   ', department: 'Science' });
    expect(invalid.status).toBe(400);

    const valid = await request(app).patch('/api/auth/profile')
      .set('Authorization', `Bearer ${registered.body.token}`)
      .send({ name: '  Profile Updated  ', department: ' Science ' });
    expect(valid.status).toBe(200);
    expect(valid.body.name).toBe('Profile Updated');
    expect(valid.body.department).toBe('Science');
  });

  it('registers a student and rejects a short password', async () => {
    const invalid = await request(app).post('/api/auth/register').send({
      name: 'Test Student', email: 'test@campus.ac.uk', password: 'short'
    });
    expect(invalid.status).toBe(400);

    const valid = await request(app).post('/api/auth/register').send({
      name: 'Test Student', email: 'test@campus.ac.uk', password: 'Password123!'
    });
    expect(valid.status).toBe(201);
    expect(valid.body.token).toBeTypeOf('string');
    expect(valid.body.user.role).toBe('student');
  });
});

describe('incident API', () => {
  it('supports student, staff and admin incident workflows end to end', async () => {
    const student = await request(app).post('/api/auth/register').send({
      name: 'Workflow Student', email: 'workflow-student@campus.ac.uk', password: 'Password123!'
    });
    const staffRecord = await User.create({
      name: 'Workflow Technician',
      email: 'workflow-technician@campus.ac.uk',
      passwordHash: await bcrypt.hash('Password123!', 4),
      role: 'staff'
    });
    const adminRecord = await User.create({
      name: 'Workflow Admin',
      email: 'workflow-admin@campus.ac.uk',
      passwordHash: await bcrypt.hash('Password123!', 4),
      role: 'admin'
    });

    const [staffLogin, adminLogin] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: staffRecord.email, password: 'Password123!' }),
      request(app).post('/api/auth/login').send({ email: adminRecord.email, password: 'Password123!' })
    ]);
    expect(staffLogin.body.user.role).toBe('staff');
    expect(adminLogin.body.user.role).toBe('admin');

    const supportResponse = await request(app).get('/api/auth/support')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    const technician = supportResponse.body.find((person: { email: string }) => person.email === staffRecord.email);
    expect(technician.id).toBe(String(staffRecord._id));

    const created = await request(app).post('/api/incidents')
      .set('Authorization', `Bearer ${student.body.token}`)
      .send({
        title: 'Unable to access lab software',
        description: 'The application in the computer lab will not open after login.',
        category: 'Software',
        priority: 'High',
        contactPreference: 'Email'
      });
    expect(created.status).toBe(201);

    const assigned = await request(app).patch(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${adminLogin.body.token}`)
      .send({ assignedTo: technician.id, status: 'In Progress' });
    expect(assigned.status).toBe(200);
    expect(String(assigned.body.assignedTo)).toBe(technician.id);

    const resolved = await request(app).patch(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${staffLogin.body.token}`)
      .send({ status: 'Resolved', resolutionNotes: 'Reinstalled the software and tested the lab account.' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.status).toBe('Resolved');

    const closed = await request(app).patch(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${adminLogin.body.token}`)
      .send({ status: 'Closed' });
    expect(closed.status).toBe(200);

    const studentIncident = await request(app).get(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${student.body.token}`);
    expect(studentIncident.body.status).toBe('Closed');
    expect(studentIncident.body.resolutionNotes).toContain('Reinstalled');

    const history = await request(app).get(`/api/incidents/${created.body._id}/history?page=1&limit=10`)
      .set('Authorization', `Bearer ${student.body.token}`);
    expect(history.body.history).toHaveLength(4);
  });

  it('accepts empty optional filters from the client incident list', async () => {
    const reporter = await request(app).post('/api/auth/register').send({
      name: 'Empty Filter Student', email: 'empty-filter@campus.ac.uk', password: 'Password123!'
    });

    const response = await request(app)
      .get('/api/incidents?status=&category=&priority=&search=&page=1&limit=10')
      .set('Authorization', `Bearer ${reporter.body.token}`);
    expect(response.status).toBe(200);
    expect(response.body.incidents).toEqual([]);
    expect(response.body.pagination).toMatchObject({ page: 1, limit: 10, total: 0 });
  });

  it('paginates incident history while preserving the newest changes first', async () => {
    const reporter = await request(app).post('/api/auth/register').send({
      name: 'History Reporter', email: 'history@campus.ac.uk', password: 'Password123!'
    });
    const created = await request(app).post('/api/incidents')
      .set('Authorization', `Bearer ${reporter.body.token}`)
      .send({
        title: 'Unable to join campus Wi-Fi',
        description: 'The campus network refuses to connect from my device.',
        category: 'Network',
        priority: 'High',
        contactPreference: 'Email'
      });
    const support = await User.create({
      name: 'History Agent',
      email: 'history-support@campus.ac.uk',
      passwordHash: await bcrypt.hash('Password123!', 4),
      role: 'staff'
    });
    const supportToken = jwt.sign({ id: String(support._id), role: 'staff' }, 'test-secret');
    await request(app).patch(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ status: 'In Progress' });

    const response = await request(app).get(`/api/incidents/${created.body._id}/history?page=1&limit=1`)
      .set('Authorization', `Bearer ${reporter.body.token}`);
    expect(response.status).toBe(200);
    expect(response.body.history).toHaveLength(1);
    expect(response.body.pagination).toMatchObject({ page: 1, limit: 1, total: 2, pages: 2 });
  });

  it('returns a validation response for malformed incident identifiers', async () => {
    const reporter = await request(app).post('/api/auth/register').send({
      name: 'Id Reporter', email: 'id-check@campus.ac.uk', password: 'Password123!'
    });

    const response = await request(app).get('/api/incidents/not-an-object-id')
      .set('Authorization', `Bearer ${reporter.body.token}`);
    expect(response.status).toBe(400);
    expect(response.body.message).toBe('The submitted record information is invalid');
  });

  it('summarises only the signed-in student incidents on the dashboard', async () => {
    const reporter = await request(app).post('/api/auth/register').send({
      name: 'Dashboard Student', email: 'dashboard@campus.ac.uk', password: 'Password123!'
    });
    await request(app).post('/api/incidents')
      .set('Authorization', `Bearer ${reporter.body.token}`)
      .send({
        title: 'Cannot open course files',
        description: 'The course files return an error when I access them on campus.',
        category: 'Software',
        priority: 'High',
        contactPreference: 'Email'
      });

    const response = await request(app).get('/api/dashboard')
      .set('Authorization', `Bearer ${reporter.body.token}`);
    expect(response.status).toBe(200);
    expect(response.body.total).toBe(1);
    expect(response.body.open).toBe(1);
    expect(response.body.priorities).toContainEqual({ name: 'High', value: 1 });
    expect(response.body.categories).toContainEqual({ name: 'Software', value: 1 });
  });

  it('returns incidents in the requested date order', async () => {
    const reporter = await request(app).post('/api/auth/register').send({
      name: 'Sort Reporter', email: 'sort@campus.ac.uk', password: 'Password123!'
    });
    const token = `Bearer ${reporter.body.token}`;
    const makeIncident = (title: string) => request(app).post('/api/incidents')
      .set('Authorization', token)
      .send({
        title,
        description: 'A detailed example incident to verify list sorting behaviour.',
        category: 'Software',
        priority: 'Low',
        contactPreference: 'Email'
      });

    await makeIncident('First reported issue');
    await new Promise((resolve) => setTimeout(resolve, 5));
    await makeIncident('Second reported issue');

    const response = await request(app).get('/api/incidents?sortBy=createdAt&sortOrder=asc')
      .set('Authorization', token);
    expect(response.status).toBe(200);
    expect(response.body.incidents.map((incident: { title: string }) => incident.title)).toEqual([
      'First reported issue',
      'Second reported issue'
    ]);
  });

  it('rejects empty support updates', async () => {
    const reporter = await request(app).post('/api/auth/register').send({
      name: 'Update Reporter', email: 'update@campus.ac.uk', password: 'Password123!'
    });
    const created = await request(app).post('/api/incidents')
      .set('Authorization', `Bearer ${reporter.body.token}`)
      .send({
        title: 'Course software crashes',
        description: 'The application closes whenever I open the submitted coursework.',
        category: 'Software',
        priority: 'High',
        contactPreference: 'Email'
      });
    const support = await User.create({
      name: 'Update Agent',
      email: 'update-support@campus.ac.uk',
      passwordHash: await bcrypt.hash('Password123!', 4),
      role: 'staff'
    });
    const supportToken = jwt.sign({ id: String(support._id), role: 'staff' }, 'test-secret');

    const response = await request(app).patch(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({});
    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/at least one/i);
  });

  it('requires incidents to move through the supported status workflow', async () => {
    const reporter = await request(app).post('/api/auth/register').send({
      name: 'Workflow Reporter', email: 'workflow@campus.ac.uk', password: 'Password123!'
    });
    const created = await request(app).post('/api/incidents')
      .set('Authorization', `Bearer ${reporter.body.token}`)
      .send({
        title: 'Unable to print coursework',
        description: 'The campus printer does not accept print jobs from my laptop.',
        category: 'Hardware',
        priority: 'Medium',
        contactPreference: 'Email'
      });
    const support = await User.create({
      name: 'Workflow Agent',
      email: 'workflow-support@campus.ac.uk',
      passwordHash: await bcrypt.hash('Password123!', 4),
      role: 'staff'
    });
    const supportToken = jwt.sign({ id: String(support._id), role: 'staff' }, 'test-secret');

    const invalidMove = await request(app).patch(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ status: 'Closed' });
    expect(invalidMove.status).toBe(400);

    const validMove = await request(app).patch(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ status: 'In Progress' });
    expect(validMove.status).toBe(200);
    expect(validMove.body.status).toBe('In Progress');
  });

  it('only assigns incidents to existing support staff', async () => {
    const reporter = await request(app).post('/api/auth/register').send({
      name: 'Reporter', email: 'reporter@campus.ac.uk', password: 'Password123!'
    });
    const created = await request(app).post('/api/incidents')
      .set('Authorization', `Bearer ${reporter.body.token}`)
      .send({
        title: 'Printer is unavailable',
        description: 'The printer in the study area is not responding.',
        category: 'Hardware',
        priority: 'Medium',
        contactPreference: 'Email'
      });

    const staff = await User.create({
      name: 'Support Agent',
      email: 'support@campus.ac.uk',
      passwordHash: await bcrypt.hash('Password123!', 4),
      role: 'staff'
    });
    const staffToken = jwt.sign({ id: String(staff._id), role: 'staff' }, 'test-secret');
    const student = await User.findOne({ email: 'reporter@campus.ac.uk' });

    const invalidAssignment = await request(app).patch(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ assignedTo: String(student?._id) });
    expect(invalidAssignment.status).toBe(400);

    const validAssignment = await request(app).patch(`/api/incidents/${created.body._id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ assignedTo: String(staff._id) });
    expect(validAssignment.status).toBe(200);
  });

  it('rejects invalid filters and pagination values', async () => {
    const user = await request(app).post('/api/auth/register').send({
      name: 'Filter Student', email: 'filter@campus.ac.uk', password: 'Password123!'
    });

    const badStatus = await request(app).get('/api/incidents?status=Waiting')
      .set('Authorization', `Bearer ${user.body.token}`);
    expect(badStatus.status).toBe(400);

    const badPage = await request(app).get('/api/incidents?page=0')
      .set('Authorization', `Bearer ${user.body.token}`);
    expect(badPage.status).toBe(400);
  });

  it('creates an incident and prevents another student from viewing it', async () => {
    const first = await request(app).post('/api/auth/register').send({
      name: 'First Student', email: 'first@campus.ac.uk', password: 'Password123!'
    });
    const incident = await request(app).post('/api/incidents')
      .set('Authorization', `Bearer ${first.body.token}`)
      .send({
        title: 'Laptop will not start',
        description: 'My university laptop stops on the startup screen.',
        category: 'Hardware',
        priority: 'High',
        contactPreference: 'Email'
      });
    expect(incident.status).toBe(201);
    expect(incident.body.status).toBe('Open');

    const second = await request(app).post('/api/auth/register').send({
      name: 'Second Student', email: 'second@campus.ac.uk', password: 'Password123!'
    });
    const denied = await request(app).get(`/api/incidents/${incident.body._id}`)
      .set('Authorization', `Bearer ${second.body.token}`);
    expect(denied.status).toBe(403);
  });
});
