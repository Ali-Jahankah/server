import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectDatabase } from './config/database.js';
import { User } from './models/User.js';
import { Incident } from './models/Incident.js';
import { IncidentHistory } from './models/IncidentHistory.js';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

async function seed() {
  let memoryServer: MongoMemoryServer | undefined;
  try {
    await connectDatabase();
  } catch {
    memoryServer = await MongoMemoryServer.create();
    await mongoose.connect(memoryServer.getUri());
  }
  await Promise.all([User.deleteMany({}), Incident.deleteMany({}), IncidentHistory.deleteMany({})]);
  const passwordHash = await bcrypt.hash('Password123!', 12);
  const student = await User.create({ name: 'Alex Student', email: 'student@campus.ac.uk', passwordHash, role: 'student', department: 'Computer Science' });
  const staff = await User.create({ name: 'Sam Technician', email: 'staff@campus.ac.uk', passwordHash, role: 'staff', department: 'IT Service Desk' });
  const admin = await User.create({ name: 'Morgan Admin', email: 'admin@campus.ac.uk', passwordHash, role: 'admin', department: 'IT Operations' });
  const data = [
    { title: 'Cannot access university email', description: 'The account password resets but email still displays an authentication error.', category: 'Accounts', priority: 'High', status: 'Open', reportedBy: student._id },
    { title: 'Wi-Fi drops in Library', description: 'The wireless connection disconnects every few minutes on the second floor.', category: 'Network', priority: 'Critical', status: 'In Progress', reportedBy: student._id, assignedTo: staff._id },
    { title: 'Lab computer will not start', description: 'Computer LAB-A12 does not pass the startup screen after a restart.', category: 'Hardware', priority: 'Medium', status: 'Resolved', reportedBy: student._id, assignedTo: staff._id, resolutionNotes: 'Replaced the faulty memory module and completed diagnostics.' },
    { title: 'Virtual learning system unavailable', description: 'The course page does not load and shows a service timeout.', category: 'Learning Systems', priority: 'High', status: 'Open', reportedBy: student._id }
  ];
  const incidents = await Incident.insertMany(data);
  await IncidentHistory.insertMany(incidents.map((incident) => ({
    incident: incident._id,
    actor: incident.assignedTo || admin._id,
    action: 'Incident created',
    changes: { status: incident.status }
  })));
  console.log('Seeded local database');
  await mongoose.disconnect();
  await memoryServer?.stop();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
