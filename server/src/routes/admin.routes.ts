import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../db/client.js';
import { requireAdmin, signToken } from '../middleware/auth.js';

const router = Router();

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

router.post('/login', async (req: Request, res: Response) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const [admin] = await query<{ id: string; name: string; email: string; passwordHash: string }>(
      'SELECT "id", "name", "email", "passwordHash" FROM "AdminUser" WHERE "email" = $1',
      [email]
    );
    if (!admin) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const token = signToken({ sub: admin.id, role: 'ADMIN', email: admin.email });
    res.cookie('admin_token', token, COOKIE_OPTIONS);
    res.json({
      token,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
      },
    });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: 'Failed to log in as admin.' });
  }
});

router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('admin_token');
  res.json({ message: 'Admin logged out.' });
});

router.get('/me', requireAdmin, (req: Request, res: Response) => {
  res.json({ admin: req.admin });
});

router.get('/overview', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const [stats] = await query<{
      totalOrganizations: number;
      activeOrganizations: number;
      totalEvents: number;
      publishedEvents: number;
      totalRegistrations: number;
      openReports: number;
    }>(
      `SELECT
        (SELECT COUNT(*)::int FROM "Organization") AS "totalOrganizations",
        (SELECT COUNT(*)::int FROM "Organization" WHERE "isActive") AS "activeOrganizations",
        (SELECT COUNT(*)::int FROM "Event") AS "totalEvents",
        (SELECT COUNT(*)::int FROM "Event" WHERE "status" = 'PUBLISHED') AS "publishedEvents",
        (SELECT COUNT(*)::int FROM "Registration") AS "totalRegistrations",
        (SELECT COUNT(*)::int FROM "EventReport" WHERE "status" = 'OPEN') AS "openReports"`
    );
    if (!stats) throw new Error('Overview query returned no result.');

    res.json({
      stats: Object.fromEntries(
        Object.entries(stats).map(([key, value]) => [key, Number(value)])
      ),
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Failed to load platform overview.' });
  }
});

router.get('/organizations', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const organizations = await query(
      `SELECT o."id", o."name", o."email", o."phone", o."logoUrl", o."description",
        o."isActive", o."createdAt",
        json_build_object('events', COUNT(e."id")::int) AS "_count"
       FROM "Organization" o
       LEFT JOIN "Event" e ON e."organizationId" = o."id"
       GROUP BY o."id"
       ORDER BY o."createdAt" DESC`
    );
    res.json({ organizations });
  } catch (err) {
    console.error('Admin organizations error:', err);
    res.status(500).json({ error: 'Failed to fetch organizations.' });
  }
});

router.patch('/organizations/:id/status', requireAdmin, async (req: Request, res: Response) => {
  try {
    const isActive = Boolean(req.body.isActive);
    const [updated] = await query(
      `UPDATE "Organization" SET "isActive" = $1, "updatedAt" = NOW()
       WHERE "id" = $2 RETURNING "id", "name", "email", "isActive"`,
      [isActive, String(req.params.id)]
    );
    if (!updated) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }
    res.json({ organization: updated });
  } catch (err) {
    console.error('Admin toggle org status error:', err);
    res.status(500).json({ error: 'Failed to update organization status.' });
  }
});

router.get('/events', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const events = await query(
      `SELECT e."id", e."slug", e."name", e."category", e."eventDate", e."status",
        e."takenDownReason", e."maxCapacity", e."createdAt",
        json_build_object('id', o."id", 'name', o."name", 'email', o."email", 'isActive', o."isActive")
          AS "organization",
        json_build_object(
          'registrations', (SELECT COUNT(*)::int FROM "Registration" r WHERE r."eventId" = e."id"),
          'reports', (SELECT COUNT(*)::int FROM "EventReport" er WHERE er."eventId" = e."id")
        ) AS "_count"
       FROM "Event" e JOIN "Organization" o ON o."id" = e."organizationId"
       ORDER BY e."createdAt" DESC`
    );
    res.json({ events });
  } catch (err) {
    console.error('Admin events error:', err);
    res.status(500).json({ error: 'Failed to fetch platform events.' });
  }
});

router.patch('/events/:id/takedown', requireAdmin, async (req: Request, res: Response) => {
  try {
    const takeDown = Boolean(req.body.takeDown);
    const reason = String(req.body.reason || '').trim();

    const updated = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE "Event" SET "status" = $1, "takenDownReason" = $2, "updatedAt" = NOW()
         WHERE "id" = $3 RETURNING *`,
        [
          takeDown ? 'TAKEN_DOWN' : 'PUBLISHED',
          takeDown ? reason || 'Taken down by platform administrator for policy violation.' : null,
          String(req.params.id),
        ]
      );
      if (takeDown && rows[0]) {
        await client.query(
          `UPDATE "EventReport" SET "status" = 'RESOLVED'
           WHERE "eventId" = $1 AND "status" = 'OPEN'`,
          [rows[0].id]
        );
      }
      return rows[0];
    });
    if (!updated) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    res.json({ event: updated });
  } catch (err) {
    console.error('Admin takedown error:', err);
    res.status(500).json({ error: 'Failed to update event status.' });
  }
});

router.get('/reports', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const reports = await query(
      `SELECT r.*,
        json_build_object(
          'id', e."id", 'name', e."name", 'slug', e."slug", 'status', e."status",
          'organization', json_build_object('name', o."name")
        ) AS "event"
       FROM "EventReport" r
       JOIN "Event" e ON e."id" = r."eventId"
       JOIN "Organization" o ON o."id" = e."organizationId"
       ORDER BY r."createdAt" DESC`
    );
    res.json({ reports });
  } catch (err) {
    console.error('Admin reports error:', err);
    res.status(500).json({ error: 'Failed to load reports.' });
  }
});

router.patch('/reports/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const status = String(req.body.status || '').toUpperCase();
    if (!['OPEN', 'RESOLVED', 'DISMISSED'].includes(status)) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }
    const [updated] = await query(
      `UPDATE "EventReport" SET "status" = $1 WHERE "id" = $2 RETURNING *`,
      [status, String(req.params.id)]
    );
    if (!updated) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    res.json({ report: updated });
  } catch (err) {
    console.error('Admin update report error:', err);
    res.status(500).json({ error: 'Failed to update report.' });
  }
});

export default router;
