import { Router, Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { requireOrg } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';

const router = Router();

router.use(requireOrg);

router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const orgId = req.org!.id;
    const now = new Date();

    const events = await prisma.event.findMany({
      where: { organizationId: orgId },
      orderBy: { eventDate: 'asc' },
      include: {
        ticketCategories: {
          select: { id: true, name: true, quantity: true },
        },
        _count: {
          select: { registrations: true },
        },
      },
    });

    const totalEvents = events.length;
    const totalActiveEvents = events.filter((e) => e.status === 'PUBLISHED').length;
    const totalRegistrations = events.reduce((sum, e) => sum + e._count.registrations, 0);

    const upcomingEvents = events.filter(
      (e) => new Date(e.eventDate) >= new Date(now.toDateString()) && e.status !== 'CANCELLED'
    );
    const pastEvents = events
      .filter((e) => new Date(e.eventDate) < new Date(now.toDateString()) || e.status === 'CANCELLED')
      .reverse();

    const recentRegistrations = await prisma.registration.findMany({
      where: {
        event: {
          organizationId: orgId,
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        event: {
          select: { id: true, name: true, slug: true },
        },
        ticketCategory: {
          select: { id: true, name: true },
        },
      },
    });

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
