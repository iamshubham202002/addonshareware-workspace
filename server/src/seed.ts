import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { pool, query } from './db/client.js';
import { ensureSchema } from './db/schema.js';
import { env } from './config/env.js';
import {
  createDefaultFormSchema,
  createDefaultLandingPageConfig,
  FormField,
} from './types/event.js';

async function main() {
  console.log('Seeding EventCraft database...');
  await ensureSchema();

  const adminHash = await bcrypt.hash(env.adminPassword, 10);
  const adminEmail = env.adminEmail.trim().toLowerCase();
  await query(
    `INSERT INTO "AdminUser" ("id", "name", "email", "passwordHash")
     VALUES (gen_random_uuid()::text, 'Platform Administrator', $1, $2)
     ON CONFLICT ("email") DO UPDATE
     SET "passwordHash" = EXCLUDED."passwordHash", "name" = EXCLUDED."name"`,
    [adminEmail, adminHash]
  );

  const orgHash = await bcrypt.hash('Password@123', 10);
  const [demoOrg] = await query<{ id: string }>(
    `INSERT INTO "Organization" (
       "id", "name", "email", "phone", "passwordHash", "description", "updatedAt"
     )
     VALUES (gen_random_uuid()::text, 'TechSphere Community', 'demo@techsphere.org',
       '+91 98765 43210', $1,
       'A community-driven technology collective hosting annual developer conferences, workshops, and hackathons across India.',
       NOW())
     ON CONFLICT ("email") DO UPDATE SET "email" = EXCLUDED."email"
     RETURNING "id"`,
    [orgHash]
  );
  if (!demoOrg) throw new Error('Demo organization upsert returned no row.');

  const [existingEvent] = await query<{ id: string }>(
    'SELECT "id" FROM "Event" WHERE "slug" = $1',
    ['techfest-2027']
  );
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

    const [createdEvent] = await query<{ id: string; slug: string }>(
      `INSERT INTO "Event" (
        "id", "organizationId", "slug", "name", "description", "category", "eventDate",
        "startTime", "endTime", "mode", "venue", "organizerDetails", "contactEmail",
        "contactPhone", "status", "maxCapacity", "registrationStart", "registrationEnd",
        "landingPageConfig", "formSchema", "updatedAt"
      ) VALUES (
        gen_random_uuid()::text, $1, 'techfest-2027', $2, $3, 'Conference', $4,
        '09:30', '17:30', 'HYBRID', $5, 'TechSphere Community', 'events@techsphere.org',
        '+91 98765 43210', 'PUBLISHED', 250, $6, $7, $8, $9, NOW()
      ) RETURNING "id", "slug"`,
      [
        demoOrg.id,
        'TechFest 2027: Future of Full-Stack & AI',
        'Join 500+ developers, designers, and engineering leaders for a full day of technical talks, hands-on workshops, and networking.',
        eventDate,
        'Bengaluru International Convention Centre, Hall B',
        regStart,
        regEnd,
        JSON.stringify(landingConfig),
        JSON.stringify(formSchema),
      ]
    );
    if (!createdEvent) throw new Error('Demo event insert returned no row.');
    const ticketCategories = await Promise.all(
      [
        { name: 'General', description: 'Standard full-day conference access', quantity: 150, sortOrder: 0 },
        { name: 'Student Pass', description: 'For college students & freshers', quantity: 70, sortOrder: 1 },
        { name: 'VIP', description: 'Front-row seating & speaker lounge', quantity: 30, sortOrder: 2 },
      ].map((ticket) =>
        query<{ id: string; name: string }>(
          `INSERT INTO "TicketCategory" (
             "id", "eventId", "name", "description", "quantity", "sortOrder", "updatedAt"
           ) VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, NOW()) RETURNING "id", "name"`,
          [createdEvent.id, ticket.name, ticket.description, ticket.quantity, ticket.sortOrder]
        )
      )
    ).then((rows) => rows.map((row) => row[0]));

    const sampleParticipants = [
      { name: 'Aarav Mehta', email: 'aarav.mehta@example.com', phone: '+91 98111 22334', catIdx: 0, daysAgo: 4 },
      { name: 'Priya Nair', email: 'priya.nair@example.com', phone: '+91 98222 33445', catIdx: 1, daysAgo: 3 },
      { name: 'Kabir Sharma', email: 'kabir.sharma@example.com', phone: '+91 98333 44556', catIdx: 1, daysAgo: 2 },
      { name: 'Sneha Kulkarni', email: 'sneha.k@example.com', phone: '+91 98444 55667', catIdx: 2, daysAgo: 1 },
      { name: 'Vikram Joshi', email: 'vikram.j@example.com', phone: '+91 98555 66778', catIdx: 0, daysAgo: 0 },
    ];

    for (const sample of sampleParticipants) {
      const cat = ticketCategories[sample.catIdx];
      if (!cat) throw new Error(`Missing demo ticket category at index ${sample.catIdx}.`);
      const createdAt = new Date();
      createdAt.setDate(createdAt.getDate() - sample.daysAgo);
      const code = `REG-2026-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      await query(
        `INSERT INTO "Registration" (
          "id", "registrationCode", "eventId", "ticketCategoryId", "participantName",
          "participantEmail", "participantPhone", "formData", "qrPayload", "emailStatus", "createdAt"
        ) VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7, $8, 'PREVIEW', $9)`,
        [
          code,
          createdEvent.id,
          cat.id,
          sample.name,
          sample.email,
          sample.phone,
          JSON.stringify({
            full_name: sample.name,
            email: sample.email,
            phone: sample.phone,
            organization_or_college: 'NIT Surathkal',
            role_track: 'Full-Stack Web',
            experience_level: 'Student / Fresher',
            dietary_or_topics: ['System Design', 'Live Coding'],
          }),
          JSON.stringify({
            code,
            eventId: createdEvent.id,
            eventSlug: createdEvent.slug,
            ticket: cat.name,
            attendee: sample.name,
          }),
          createdAt,
        ]
      );
    }
  }

  console.log('Seed completed successfully!');
  console.log(`Demo Org Login   -> demo@techsphere.org / Password@123`);
  console.log(`Admin account ready for ${adminEmail}; use ADMIN_PASSWORD from the environment.`);
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
