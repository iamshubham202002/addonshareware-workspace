import { Router, Request, Response } from 'express';
import { query } from '../db/client.js';
import { requireOrg } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';

const router = Router();

router.use(requireOrg);

type DashboardEvent = Record<string, unknown> & {
  status: string;
  eventDate: Date | string;
  ticket_categories: unknown;
  registration_count: number;
};

router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const orgId = req.org!.id;
    const now = new Date();

    const events = await query<DashboardEvent>(
      `SELECT e.*,
        (SELECT COUNT(*)::int FROM "Registration" r WHERE r."eventId" = e."id") AS registration_count,
        COALESCE(
          (SELECT json_agg(json_build_object('id', t."id", 'name', t."name", 'quantity', t."quantity"))
           FROM "TicketCategory" t WHERE t."eventId" = e."id"),
          '[]'::json
        ) AS ticket_categories
       FROM "Event" e
       WHERE e."organizationId" = $1
       ORDER BY e."eventDate" ASC`,
      [orgId]
    );
    const mappedEvents = events.map((event) => ({
      ...event,
      ticketCategories: event.ticket_categories,
      _count: { registrations: event.registration_count },
    }));

    const totalEvents = mappedEvents.length;
    const totalActiveEvents = mappedEvents.filter((e) => e.status === 'PUBLISHED').length;
    const totalRegistrations = mappedEvents.reduce(
      (sum, e) => sum + Number(e._count.registrations),
      0
    );

    const upcomingEvents = mappedEvents.filter(
      (e) => new Date(String(e.eventDate)) >= new Date(now.toDateString()) && e.status !== 'CANCELLED'
    );
    const pastEvents = mappedEvents
      .filter((e) => new Date(String(e.eventDate)) < new Date(now.toDateString()) || e.status === 'CANCELLED')
      .reverse();

    const recentRegistrations = await query<Record<string, unknown>>(
      `SELECT r.*,
        json_build_object('id', e."id", 'name', e."name", 'slug', e."slug") AS event,
        json_build_object('id', t."id", 'name', t."name") AS "ticketCategory"
       FROM "Registration" r
       JOIN "Event" e ON e."id" = r."eventId"
       JOIN "TicketCategory" t ON t."id" = r."ticketCategoryId"
       WHERE e."organizationId" = $1
       ORDER BY r."createdAt" DESC
       LIMIT 10`,
      [orgId]
    );

    res.json({
      stats: {
        totalEvents,
        totalActiveEvents,
        totalRegistrations,
      },
      upcomingEvents,
      pastEvents,
      recentRegistrations,
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Failed to load organization dashboard.' });
  }
});

router.post('/upload', uploadImage.single('file'), (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: 'No image file uploaded.' });
    return;
  }
  res.status(201).json({
    url: `/uploads/${req.file.filename}`,
    filename: req.file.originalname,
  });
});

router.post('/upload-multiple', uploadImage.array('files', 10), (req: Request, res: Response) => {
  const files = (req.files as Express.Multer.File[]) || [];
  if (files.length === 0) {
    res.status(400).json({ error: 'No image files uploaded.' });
    return;
  }
  res.status(201).json({
    files: files.map((f) => ({
      url: `/uploads/${f.filename}`,
      filename: f.originalname,
    })),
  });
});

export default router;
