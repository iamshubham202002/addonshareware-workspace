import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from './config/prisma.js';
import { env } from './config/env.js';
import {
  createDefaultFormSchema,
  createDefaultLandingPageConfig,
  FormField,
} from './types/event.js';

async function main() {
  console.log('Seeding EventCraft database...');

  const adminHash = await bcrypt.hash(env.adminPassword, 10);
  await prisma.adminUser.upsert({
    where: { email: env.adminEmail },
    update: { passwordHash: adminHash, name: 'Platform Administrator' },
    create: {
      name: 'Platform Administrator',
      email: env.adminEmail,
      passwordHash: adminHash,
    },
  });

  const orgHash = await bcrypt.hash('Password@123', 10);
  const demoOrg = await prisma.organization.upsert({
    where: { email: 'demo@techsphere.org' },
    update: {},
    create: {
      name: 'TechSphere Community',
      email: 'demo@techsphere.org',
      phone: '+91 98765 43210',
      passwordHash: orgHash,
      description:
        'A community-driven technology collective hosting annual developer conferences, workshops, and hackathons across India.',
      isActive: true,
    },
  });

  const existingEvent = await prisma.event.findUnique({ where: { slug: 'techfest-2027' } });
  if (!existingEvent) {
    const eventDate = new Date();
    eventDate.setDate(eventDate.getDate() + 30);

    const regStart = new Date();
    regStart.setDate(regStart.getDate() - 7);

    const regEnd = new Date();
    regEnd.setDate(regEnd.getDate() + 28);

    const landingConfig = createDefaultLandingPageConfig({
      name: 'TechFest 2027: Future of Full-Stack & AI',
      description:
        'Join 500+ developers, designers, and engineering leaders for a full day of technical talks, hands-on workshops, and networking.',
      venue: 'Bengaluru International Convention Centre, Hall B',
      organizerDetails: 'TechSphere Community',
      contactEmail: 'events@techsphere.org',
      contactPhone: '+91 98765 43210',
    });

    landingConfig.templateId = 'modern-hero';
    landingConfig.highlights = [
      '12+ Industry Speakers & Live Demos',
      '100% Free Entry with Instant QR Pass',
      'Hands-on Cloud & AI Engineering Track',
    ];
    landingConfig.sections = landingConfig.sections.map((sec) => {
      if (sec.type === 'sponsors') {
        return {
          ...sec,
          enabled: true,
          data: {
            sponsors: [
              { id: 'sp-1', name: 'Addon Cloud', tier: 'Platinum Partner', website: 'https://example.com' },
              { id: 'sp-2', name: 'DevForge Labs', tier: 'Gold Sponsor', website: 'https://example.com' },
            ],
          },
        };
      }
      if (sec.type === 'speakers') {
        return {
          ...sec,
          data: {
            speakers: [
              {
                id: 'spk-1',
                name: 'Dr. Ananya Rao',
                role: 'Principal Architect, TechLabs',
                bio: 'Architecting high-throughput distributed web platforms and developer tooling.',
              },
              {
                id: 'spk-2',
                name: 'Rohan Deshmukh',
                role: 'Staff Frontend Engineer, PixelCore',
                bio: 'Specializes in design systems, accessibility, and modern React architectures.',
              },
            ],
          },
        };
      }
      return sec;
    });

    const formSchema: FormField[] = [
      ...createDefaultFormSchema(),
      {
        id: 'role_track',
        label: 'Primary Track Interest',
        type: 'dropdown',
        required: true,
        options: ['Full-Stack Web', 'AI & ML Engineering', 'Cloud & DevOps', 'UI/UX Design'],
      },
      {
        id: 'experience_level',
        label: 'Experience Level',
        type: 'radio',
        required: true,
        options: ['Student / Fresher', '1-3 Years', '3+ Years'],
      },
      {
        id: 'dietary_or_topics',
        label: 'Topics You Want Covered',
        type: 'checkbox',
        required: false,
        options: ['System Design', 'Live Coding', 'Career Q&A', 'Open Source'],
      },
    ];

    const createdEvent = await prisma.event.create({
      data: {
        organizationId: demoOrg.id,
        slug: 'techfest-2027',
        name: 'TechFest 2027: Future of Full-Stack & AI',
        description:
          'Join 500+ developers, designers, and engineering leaders for a full day of technical talks, hands-on workshops, and networking.',
        category: 'Conference',
        eventDate,
        startTime: '09:30',
        endTime: '17:30',
        mode: 'HYBRID',
        venue: 'Bengaluru International Convention Centre, Hall B',
        organizerDetails: 'TechSphere Community',
        contactEmail: 'events@techsphere.org',
        contactPhone: '+91 98765 43210',
        status: 'PUBLISHED',
        maxCapacity: 250,
        registrationStart: regStart,
        registrationEnd: regEnd,
        landingPageConfig: JSON.stringify(landingConfig),
        formSchema: JSON.stringify(formSchema),
        ticketCategories: {
          create: [
            { name: 'General', description: 'Standard full-day conference access', quantity: 150, sortOrder: 0 },
            { name: 'Student Pass', description: 'For college students & freshers', quantity: 70, sortOrder: 1 },
            { name: 'VIP', description: 'Front-row seating & speaker lounge', quantity: 30, sortOrder: 2 },
          ],
        },
      },
      include: { ticketCategories: true },
    });

    const sampleParticipants = [
      { name: 'Aarav Mehta', email: 'aarav.mehta@example.com', phone: '+91 98111 22334', catIdx: 0, daysAgo: 4 },
      { name: 'Priya Nair', email: 'priya.nair@example.com', phone: '+91 98222 33445', catIdx: 1, daysAgo: 3 },
      { name: 'Kabir Sharma', email: 'kabir.sharma@example.com', phone: '+91 98333 44556', catIdx: 1, daysAgo: 2 },
      { name: 'Sneha Kulkarni', email: 'sneha.k@example.com', phone: '+91 98444 55667', catIdx: 2, daysAgo: 1 },
      { name: 'Vikram Joshi', email: 'vikram.j@example.com', phone: '+91 98555 66778', catIdx: 0, daysAgo: 0 },
    ];

    for (const sample of sampleParticipants) {
      const cat = createdEvent.ticketCategories[sample.catIdx];
      const createdAt = new Date();
      createdAt.setDate(createdAt.getDate() - sample.daysAgo);
      const code = `REG-2026-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      await prisma.registration.create({
        data: {
          registrationCode: code,
          eventId: createdEvent.id,
          ticketCategoryId: cat.id,
          participantName: sample.name,
          participantEmail: sample.email,
          participantPhone: sample.phone,
          formData: JSON.stringify({
            full_name: sample.name,
            email: sample.email,
            phone: sample.phone,
            organization_or_college: 'NIT Surathkal',
            role_track: 'Full-Stack Web',
            experience_level: 'Student / Fresher',
            dietary_or_topics: ['System Design', 'Live Coding'],
          }),
          qrPayload: JSON.stringify({
            code,
            eventId: createdEvent.id,
            eventSlug: createdEvent.slug,
            ticket: cat.name,
            attendee: sample.name,
          }),
          emailStatus: 'PREVIEW',
          createdAt,
        },
      });
    }
  }

  console.log('Seed completed successfully!');
  console.log(`Demo Org Login   -> demo@techsphere.org / Password@123`);
  console.log(`Admin Login      -> ${env.adminEmail} / ${env.adminPassword}`);
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
