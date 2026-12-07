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
  const passwordHash = await bcrypt.hash('Password123!', 12);
  const [student, staff, admin] = await Promise.all([
    User.findOneAndUpdate(
      { email: 'student@campus.ac.uk' },
      { $set: { name: 'Alex Student', passwordHash, role: 'student', department: 'Computer Science' } },
      { new: true, upsert: true, runValidators: true }
    ),
    User.findOneAndUpdate(
      { email: 'staff@campus.ac.uk' },
      { $set: { name: 'Sam Technician', passwordHash, role: 'staff', department: 'IT Service Desk' } },
      { new: true, upsert: true, runValidators: true }
    ),
    User.findOneAndUpdate(
      { email: 'admin@campus.ac.uk' },
      { $set: { name: 'Morgan Admin', passwordHash, role: 'admin', department: 'IT Operations' } },
      { new: true, upsert: true, runValidators: true }
    )
  ]);
  const data = [
    { title: 'Cannot access university email', description: 'The account password resets but email still displays an authentication error.', category: 'Accounts', priority: 'High', status: 'Open', reportedBy: student._id },
    { title: 'Wi-Fi drops in Library', description: 'The wireless connection disconnects every few minutes on the second floor.', category: 'Network', priority: 'Critical', status: 'In Progress', reportedBy: student._id, assignedTo: staff._id },
    { title: 'Lab computer will not start', description: 'Computer LAB-A12 does not pass the startup screen after a restart.', category: 'Hardware', priority: 'Medium', status: 'Resolved', reportedBy: student._id, assignedTo: staff._id, resolutionNotes: 'Replaced the faulty memory module and completed diagnostics.' },
    { title: 'Virtual learning system unavailable', description: 'The course page does not load and shows a service timeout.', category: 'Learning Systems', priority: 'High', status: 'Open', reportedBy: student._id }
  ];
  const incidents = await Promise.all(data.map((incident) =>
    Incident.findOneAndUpdate(
      { title: incident.title, reportedBy: incident.reportedBy },
      { $setOnInsert: incident },
      { new: true, upsert: true, runValidators: true }
    )
  ));
  await Promise.all(incidents.map((incident) =>
    IncidentHistory.findOneAndUpdate(
      { incident: incident._id, action: 'Incident created' },
      {
        $setOnInsert: {
          actor: incident.assignedTo || admin._id,
          changes: { status: incident.status }
        }
      },
      { upsert: true, setDefaultsOnInsert: true }
    )
  ));
  console.log('Seeded demo accounts and sample incidents; existing records were preserved');
  await mongoose.disconnect();
  await memoryServer?.stop();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
