import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../lib/mongodb';
import { User } from '../models/User';
import { createDefaultChallengesForUser } from '../lib/services/challengeService';
import { DEFAULT_TARGET } from '../lib/challengeGenerator';

async function seed() {
  await connectDB();
  const people = [
    {
      role: 'person1' as const,
      name: process.env.PERSON1_NAME || 'Sunand',
      email: process.env.PERSON1_EMAIL || 'sunand@savings2027.local',
      password: process.env.PERSON1_PASSWORD || 'Savings2027!',
      goalName: "Sunand's 2027 Savings",
      motivationalMessage: 'Small steps every day build a year of abundance.',
    },
    {
      role: 'person2' as const,
      name: process.env.PERSON2_NAME || 'Sida',
      email: process.env.PERSON2_EMAIL || 'sida@savings2027.local',
      password: process.env.PERSON2_PASSWORD || 'Savings2027!',
      goalName: "Sida's 2027 Savings",
      motivationalMessage: 'Discipline is choosing what you want most over what you want now.',
    },
  ];

  for (const p of people) {
    const existing = await User.findOne({ $or: [{ email: p.email }, { role: p.role }] });
    if (existing) {
      console.log(`✓ ${p.role} already exists (${existing.email}) — skipping`);
      continue;
    }
    const passwordHash = await bcrypt.hash(p.password, 10);
    const user = await User.create({
      name: p.name,
      email: p.email.toLowerCase(),
      passwordHash,
      role: p.role,
      targetAmount: DEFAULT_TARGET,
      goalName: p.goalName,
      motivationalMessage: p.motivationalMessage,
    });
    await createDefaultChallengesForUser(user, DEFAULT_TARGET);
    console.log(`✓ Created ${p.role}: ${p.email} / ${p.password} with all 5 challenges (250 boxes totaling ₹1,00,000)`);
  }

  await disconnectDB();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
