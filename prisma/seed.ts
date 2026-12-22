import 'dotenv/config';
import {
  PrismaClient,
  type BookingStatus,
  type PaymentStatus,
  type SportType,
  type UserRole,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const SALT_ROUNDS = 10;

interface SeedUserInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

interface SeedTurfInput {
  name: string;
  location: string;
  sportType: SportType;
  pricePerHour: number;
  imageUrl: string;
  description: string;
  ownerEmail: string;
}

interface SeedBookingInput {
  stripeSessionId: string;
  turfName: string;
  playerEmail: string;
  dayOffset: number;
  timeSlot: string;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
}

const seedUsers: SeedUserInput[] = [
  { name: 'TurfSync Admin', email: 'admin@turfsync.com', password: 'Admin@123', role: 'ADMIN' },
  { name: 'Rafiqul Islam', email: 'owner@turfsync.com', password: 'Owner@123', role: 'OWNER' },
  { name: 'Tanvir Ahmed', email: 'owner2@turfsync.com', password: 'Owner@123', role: 'OWNER' },
  { name: 'Nabil Hasan', email: 'player@turfsync.com', password: 'Player@123', role: 'PLAYER' },
  { name: 'Samiul Karim', email: 'player2@turfsync.com', password: 'Player@123', role: 'PLAYER' },
];

const seedTurfs: SeedTurfInput[] = [
  {
    name: 'Banani Arena 7-a-Side',
    location: 'Banani, Dhaka',
    sportType: 'FOOTBALL',
    pricePerHour: 3500,
    imageUrl: 'https://images.unsplash.com/photo-1529900748604-07564a03e7a6?auto=format&fit=crop&w=1200&q=80',
    description: 'FIFA-grade synthetic football turf with LED floodlights, dugouts, and dedicated parking in Banani.',
    ownerEmail: 'owner@turfsync.com',
  },
  {
    name: 'Dhanmondi Premier Football Club',
    location: 'Dhanmondi, Dhaka',
    sportType: 'FOOTBALL',
    pricePerHour: 2800,
    imageUrl: 'https://images.unsplash.com/photo-1551958219-acbc608c6377?auto=format&fit=crop&w=1200&q=80',
    description: 'All-weather 5-a-side and 6-a-side football ground located in central Dhanmondi with locker rooms.',
    ownerEmail: 'owner@turfsync.com',
  },
  {
    name: 'Gulshan Cricket Cage Pro',
    location: 'Gulshan, Dhaka',
    sportType: 'CRICKET',
    pricePerHour: 2400,
    imageUrl: 'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1200&q=80',
    description: 'Indoor netted box cricket facility with bowling machine option, shock-absorbent mat, and scoreboard.',
    ownerEmail: 'owner@turfsync.com',
  },
  {
    name: 'Uttara Smash Badminton Hub',
    location: 'Uttara, Dhaka',
    sportType: 'BADMINTON',
    pricePerHour: 1200,
    imageUrl: 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1200&q=80',
    description: 'Air-conditioned wooden-floor badminton courts with glare-free overhead lighting and racket rental.',
    ownerEmail: 'owner@turfsync.com',
  },
  {
    name: 'Agrabad Kickoff Turf',
    location: 'Agrabad, Chattogram',
    sportType: 'FOOTBALL',
    pricePerHour: 2600,
    imageUrl: 'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?auto=format&fit=crop&w=1200&q=80',
    description: 'Spacious outdoor turf arena in Agrabad featuring shaded seating, drinking water, and night lighting.',
    ownerEmail: 'owner2@turfsync.com',
  },
  {
    name: 'Nasirabad Box Cricket Arena',
    location: 'Nasirabad, Chattogram',
    sportType: 'CRICKET',
    pricePerHour: 2200,
    imageUrl: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=1200&q=80',
    description: 'High-net rooftop box cricket pitch ideal for evening corporate leagues and friendly tournaments.',
    ownerEmail: 'owner2@turfsync.com',
  },
  {
    name: 'Zindabazar Royal Tennis Court',
    location: 'Zindabazar, Sylhet',
    sportType: 'TENNIS',
    pricePerHour: 4500,
    imageUrl: 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=1200&q=80',
    description: 'Championship hard-court tennis surface in Sylhet with pro lighting, ball boy service, and lounge.',
    ownerEmail: 'owner2@turfsync.com',
  },
  {
    name: 'Ambarkhana Shuttle Zone',
    location: 'Ambarkhana, Sylhet',
    sportType: 'BADMINTON',
    pricePerHour: 1500,
    imageUrl: 'https://images.unsplash.com/photo-1613918108466-292b78a0ef95?auto=format&fit=crop&w=1200&q=80',
    description: 'BWF-standard synthetic mat badminton courts with comfortable gallery seating and clean showers.',
    ownerEmail: 'owner2@turfsync.com',
  },
];

const formatDateWithOffset = (offsetDays: number): string => {
  const target = new Date(Date.now() + offsetDays * 86_400_000);
  return target.toISOString().slice(0, 10);
};

const seedBookings: SeedBookingInput[] = [
  {
    stripeSessionId: 'seed_session_01',
    turfName: 'Banani Arena 7-a-Side',
    playerEmail: 'player@turfsync.com',
    dayOffset: 1,
    timeSlot: '18:00-19:00',
    status: 'PAID',
    paymentStatus: 'PAID',
  },
  {
    stripeSessionId: 'seed_session_02',
    turfName: 'Dhanmondi Premier Football Club',
    playerEmail: 'player@turfsync.com',
    dayOffset: 2,
    timeSlot: '19:00-20:00',
    status: 'APPROVED',
    paymentStatus: 'PAID',
  },
  {
    stripeSessionId: 'seed_session_03',
    turfName: 'Gulshan Cricket Cage Pro',
    playerEmail: 'player2@turfsync.com',
    dayOffset: -2,
    timeSlot: '17:00-18:00',
    status: 'COMPLETED',
    paymentStatus: 'PAID',
  },
  {
    stripeSessionId: 'seed_session_04',
    turfName: 'Agrabad Kickoff Turf',
    playerEmail: 'player2@turfsync.com',
    dayOffset: 3,
    timeSlot: '20:00-21:00',
    status: 'PAID',
    paymentStatus: 'PAID',
  },
  {
    stripeSessionId: 'seed_session_05',
    turfName: 'Zindabazar Royal Tennis Court',
    playerEmail: 'player@turfsync.com',
    dayOffset: -1,
    timeSlot: '16:00-17:00',
    status: 'COMPLETED',
    paymentStatus: 'PAID',
  },
  {
    stripeSessionId: 'seed_session_06',
    turfName: 'Ambarkhana Shuttle Zone',
    playerEmail: 'player2@turfsync.com',
    dayOffset: 4,
    timeSlot: '15:00-16:00',
    status: 'CANCELLED',
    paymentStatus: 'UNPAID',
  },
];

async function main(): Promise<void> {
  const userIdByEmail = new Map<string, string>();

  for (const input of seedUsers) {
    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
    const user = await prisma.user.upsert({
      where: { email: input.email },
      update: {
        name: input.name,
        role: input.role,
        status: 'ACTIVE',
        isDeleted: false,
      },
      create: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        status: 'ACTIVE',
        isDeleted: false,
      },
      select: { id: true, email: true },
    });
    userIdByEmail.set(user.email, user.id);
  }

  const turfByName = new Map<string, { id: string; pricePerHour: number }>();

  for (const input of seedTurfs) {
    const ownerId = userIdByEmail.get(input.ownerEmail);
    if (!ownerId) {
      throw new Error(`Owner not found for seeded turf: ${input.ownerEmail}`);
    }

    const existingTurf = await prisma.turf.findFirst({
      where: { name: input.name, ownerId },
      select: { id: true, pricePerHour: true },
    });

    if (existingTurf) {
      const updated = await prisma.turf.update({
        where: { id: existingTurf.id },
        data: {
          location: input.location,
          sportType: input.sportType,
          pricePerHour: input.pricePerHour,
          imageUrl: input.imageUrl,
          description: input.description,
          isActive: true,
          isDeleted: false,
        },
        select: { id: true, pricePerHour: true },
      });
      turfByName.set(input.name, updated);
    } else {
      const created = await prisma.turf.create({
        data: {
          name: input.name,
          location: input.location,
          sportType: input.sportType,
          pricePerHour: input.pricePerHour,
          imageUrl: input.imageUrl,
          description: input.description,
          ownerId,
          isActive: true,
          isDeleted: false,
        },
        select: { id: true, pricePerHour: true },
      });
      turfByName.set(input.name, created);
    }
  }

  for (const input of seedBookings) {
    const turf = turfByName.get(input.turfName);
    const playerId = userIdByEmail.get(input.playerEmail);
    if (!turf || !playerId) {
      throw new Error(`Missing turf or player for booking seed: ${input.stripeSessionId}`);
    }

    const bookingDate = formatDateWithOffset(input.dayOffset);
    const paidAt = input.paymentStatus === 'PAID' ? new Date() : null;

    await prisma.booking.upsert({
      where: { stripeSessionId: input.stripeSessionId },
      update: {
        status: input.status,
        paymentStatus: input.paymentStatus,
        totalAmount: turf.pricePerHour,
        bookingDate,
        timeSlot: input.timeSlot,
      },
      create: {
        turfId: turf.id,
        playerId,
        bookingDate,
        timeSlot: input.timeSlot,
        totalAmount: turf.pricePerHour,
        status: input.status,
        paymentStatus: input.paymentStatus,
        stripeSessionId: input.stripeSessionId,
        paidAt,
      },
    });
  }

  const [userCount, turfCount, bookingCount] = await Promise.all([
    prisma.user.count(),
    prisma.turf.count(),
    prisma.booking.count(),
  ]);

  console.log(
    `Seed complete (idempotent): users=${userCount}, turfs=${turfCount}, bookings=${bookingCount}`,
  );
}

main()
  .catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
