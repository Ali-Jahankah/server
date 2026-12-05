import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { app } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Incident } from '../src/models/Incident.js';

let mongo: MongoMemoryServer;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret';
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Incident.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe('authentication API', () => {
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
