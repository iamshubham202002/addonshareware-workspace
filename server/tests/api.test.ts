import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/client.js';
import { ensureSchema } from '../src/db/schema.js';
import { env } from '../src/config/env.js';

const app = createApp();

describe('EventCraft API End-to-End & Security Tests', () => {
  const uniqueSuffix = Date.now();
  const orgAEmail = `orga-${uniqueSuffix}@test.org`;
  const orgBEmail = `orgb-${uniqueSuffix}@test.org`;
  let orgAToken = '';
  let orgBToken = '';
  let orgAId = '';
  let eventAId = '';
  let eventASlug = '';
  let generalTicketId = '';
  let adminToken = '';

  beforeAll(async () => {
    await ensureSchema();
    const adminHash = await bcrypt.hash(env.adminPassword, 10);
    await query(
      `INSERT INTO "AdminUser" ("id", "name", "email", "passwordHash")
       VALUES (gen_random_uuid()::text, 'Test Admin', $1, $2)
       ON CONFLICT ("email") DO NOTHING`,
      [env.adminEmail, adminHash]
    );
  });

  afterAll(async () => {
    await query('DELETE FROM "Organization" WHERE "email" = ANY($1::text[])', [
      [orgAEmail, orgBEmail],
    ]);
    await pool.end();
  });

  it('registers two organizations with hashed passwords', async () => {
    const resA = await request(app).post('/api/auth/register').send({
      name: 'Org Alpha',
      email: orgAEmail,
      phone: '+91 90000 11111',
      password: 'Password123!',
      description: 'Organization Alpha hosts tech workshops and meetups.',
    });
    expect(resA.status).toBe(201);
    expect(resA.body.token).toBeTruthy();
    expect(resA.body.organization.passwordHash).toBeUndefined();
    orgAToken = resA.body.token;
    orgAId = resA.body.organization.id;

    const [dbOrg] = await query<{ passwordHash: string }>(
      'SELECT "passwordHash" FROM "Organization" WHERE "id" = $1',
      [orgAId]
    );
    expect(dbOrg?.passwordHash).not.toBe('Password123!');
    expect(dbOrg?.passwordHash.startsWith('$2')).toBe(true);

    const resB = await request(app).post('/api/auth/register').send({
      name: 'Org Beta',
      email: orgBEmail,
      phone: '+91 90000 22222',
      password: 'Password123!',
      description: 'Organization Beta hosts design conferences.',
    });
    expect(resB.status).toBe(201);
    orgBToken = resB.body.token;
  });

  it('creates an event, updates landing page, dynamic form, and ticket capacity', async () => {
    const tomorrow = new Date(Date.now() + 86400000 * 10).toISOString().slice(0, 10);
    const regStart = new Date(Date.now() - 3600000).toISOString();
    const regEnd = new Date(Date.now() + 86400000 * 5).toISOString();

    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        name: `Test Summit ${uniqueSuffix}`,
        description: 'An end-to-end test summit with dynamic form validation.',
        category: 'Conference',
        eventDate: tomorrow,
        startTime: '10:00',
        endTime: '16:00',
        mode: 'ONLINE',
        venue: 'https://meet.example.com/summit',
        organizerDetails: 'Org Alpha Team',
        contactEmail: orgAEmail,
        contactPhone: '+91 90000 11111',
        maxCapacity: 2,
        registrationStart: regStart,
        registrationEnd: regEnd,
      });

    expect(createRes.status).toBe(201);
    eventAId = createRes.body.event.id;
    eventASlug = createRes.body.event.slug;

    const formRes = await request(app)
      .put(`/api/events/${eventAId}/form-schema`)
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        formSchema: [
          { id: 'full_name', label: 'Full Name', type: 'short_text', required: true },
          { id: 'email', label: 'Email', type: 'email', required: true },
          { id: 'phone', label: 'Phone', type: 'phone', required: true },
          {
            id: 'age',
            label: 'Age',
            type: 'number',
            required: true,
            validation: { min: 18, max: 60 },
          },
        ],
      });
    expect(formRes.status).toBe(200);

    const ticketRes = await request(app)
      .put(`/api/events/${eventAId}/tickets`)
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        maxCapacity: 2,
        ticketCategories: [
          { name: 'General', description: 'Free pass', quantity: 1 },
          { name: 'VIP', description: 'Front row', quantity: 2 },
        ],
      });
    expect(ticketRes.status).toBe(200);
    generalTicketId = ticketRes.body.event.ticketCategories[0].id;

    const pubRes = await request(app)
      .patch(`/api/events/${eventAId}/status`)
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({ status: 'PUBLISHED' });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.event.status).toBe('PUBLISHED');
  });

  it('enforces server-side isolation so Org B cannot access or mutate Org A events', async () => {
    const getRes = await request(app)
      .get(`/api/events/${eventAId}`)
      .set('Authorization', `Bearer ${orgBToken}`);
    expect(getRes.status).toBe(403);

    const regRes = await request(app)
      .get(`/api/events/${eventAId}/registrations`)
      .set('Authorization', `Bearer ${orgBToken}`);
    expect(regRes.status).toBe(403);

    const delRes = await request(app)
      .delete(`/api/events/${eventAId}`)
      .set('Authorization', `Bearer ${orgBToken}`);
    expect(delRes.status).toBe(403);
  });

  it('validates dynamic form fields on the server and enforces ticket capacity limits', async () => {
    // Invalid email and age < 18
    const invalidRes = await request(app)
      .post(`/api/public/events/${eventASlug}/register`)
      .send({
        ticketCategoryId: generalTicketId,
        formData: {
          full_name: 'Tester One',
          email: 'not-an-email',
          phone: '+91 99999 88888',
          age: '15',
        },
      });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.fieldErrors.email).toBeTruthy();
    expect(invalidRes.body.fieldErrors.age).toBeTruthy();

    // Valid registration #1 (fills General quantity = 1)
    const okRes = await request(app)
      .post(`/api/public/events/${eventASlug}/register`)
      .send({
        ticketCategoryId: generalTicketId,
        formData: {
          full_name: 'Tester One',
          email: 'tester1@example.com',
          phone: '+91 99999 88888',
          age: '22',
        },
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.registration.registrationCode).toMatch(/^REG-\d{4}-[A-F0-9]{6}$/);
    expect(okRes.body.registration.qrDataUrl).toContain('data:image/png;base64');

    // Second registration for General (quantity = 1) must be rejected with 409 CATEGORY_FULL
    const fullCatRes = await request(app)
      .post(`/api/public/events/${eventASlug}/register`)
      .send({
        ticketCategoryId: generalTicketId,
        formData: {
          full_name: 'Tester Two',
          email: 'tester2@example.com',
          phone: '+91 99999 77777',
          age: '24',
        },
      });
    expect(fullCatRes.status).toBe(409);

    // Export CSV works for Org A
    const csvRes = await request(app)
      .get(`/api/events/${eventAId}/registrations/export`)
      .set('Authorization', `Bearer ${orgAToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Registration ID,Ticket Category,Participant Name');
    expect(csvRes.text).toContain('Tester One');
  });

  it('allows platform admin to inspect stats and take down an event', async () => {
    const loginRes = await request(app).post('/api/admin/login').send({
      email: env.adminEmail,
      password: env.adminPassword,
    });
    expect(loginRes.status).toBe(200);
    adminToken = loginRes.body.token;

    const ovRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(ovRes.status).toBe(200);
    expect(ovRes.body.stats.totalOrganizations).toBeGreaterThanOrEqual(2);

    const tdRes = await request(app)
      .patch(`/api/admin/events/${eventAId}/takedown`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ takeDown: true, reason: 'Automated test takedown' });
    expect(tdRes.status).toBe(200);
    expect(tdRes.body.event.status).toBe('TAKEN_DOWN');
  });
});
