import 'dotenv/config';
import { app } from './app.js';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { Incident } from './models/Incident.js';

const port = Number(process.env.PORT) || 5001;

async function start() {
  let memoryServer: MongoMemoryServer | undefined;
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/campus_service_desk');
    console.log(`Connected to MongoDB database "${mongoose.connection.name}"`);
  } catch {
    memoryServer = await MongoMemoryServer.create();
    await mongoose.connect(memoryServer.getUri());
    console.log(`Connected to in-memory MongoDB database "${mongoose.connection.name}"`);
    const passwordHash = await bcrypt.hash('Password123!', 12);
    const student = await User.create({ name: 'Alex Student', email: 'student@campus.ac.uk', passwordHash, role: 'student', department: 'Computer Science' });
    const staff = await User.create({ name: 'Sam Technician', email: 'staff@campus.ac.uk', passwordHash, role: 'staff', department: 'IT Service Desk' });
    await Incident.insertMany([
      { title: 'Cannot access university email', description: 'The account password resets but email still displays an authentication error.', category: 'Accounts', priority: 'High', status: 'Open', reportedBy: student._id },
      { title: 'Wi-Fi drops in Library', description: 'The wireless connection disconnects every few minutes on the second floor.', category: 'Network', priority: 'Critical', status: 'In Progress', reportedBy: student._id, assignedTo: staff._id }
    ]);
  }
  app.listen(port, () => console.log(`Campus service desk API listening on port ${port}`));
  process.on('SIGINT', async () => {
    await mongoose.disconnect();
    await memoryServer?.stop();
    process.exit(0);
  });
}

start().catch((error) => {
  console.error('Database connection failed', error);
  process.exit(1);
});
