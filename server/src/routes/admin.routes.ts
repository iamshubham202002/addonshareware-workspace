import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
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

    const admin = await prisma.adminUser.findUnique({ where: { email } });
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
    const [
      totalOrganizations,
      activeOrganizations,
      totalEvents,
      publishedEvents,
      totalRegistrations,
      openReports,
    ] = await Promise.all([
      prisma.organization.count(),
      prisma.organization.count({ where: { isActive: true } }),
      prisma.event.count(),
      prisma.event.count({ where: { status: 'PUBLISHED' } }),
      prisma.registration.count(),
      prisma.eventReport.count({ where: { status: 'OPEN' } }),
    ]);

    res.json({
      stats: {
        totalOrganizations,
        activeOrganizations,
        totalEvents,
        publishedEvents,
        totalRegistrations,
        openReports,
      },
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Failed to load platform overview.' });
  }
});

router.get('/organizations', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const organizations = await prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        logoUrl: true,
        description: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: { events: true },
        },
      },
    });
    res.json({ organizations });
  } catch (err) {
    console.error('Admin organizations error:', err);
    res.status(500).json({ error: 'Failed to fetch organizations.' });
  }
});

router.patch('/organizations/:id/status', requireAdmin, async (req: Request, res: Response) => {
  try {
    const isActive = Boolean(req.body.isActive);
    const updated = await prisma.organization.update({
      where: { id: String(req.params.id) },
      data: { isActive },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
      },
    });
    res.json({ organization: updated });
  } catch (err) {
    console.error('Admin toggle org status error:', err);
    res.status(500).json({ error: 'Failed to update organization status.' });
  }
});

router.get('/events', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const events = await prisma.event.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        slug: true,
        name: true,
        category: true,
        eventDate: true,
        status: true,
        takenDownReason: true,
        maxCapacity: true,
        createdAt: true,
        organization: {
          select: { id: true, name: true, email: true, isActive: true },
        },
        _count: {
          select: { registrations: true, reports: true },
        },
      },
    });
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

    const updated = await prisma.event.update({
      where: { id: String(req.params.id) },
      data: {
        status: takeDown ? 'TAKEN_DOWN' : 'PUBLISHED',
        takenDownReason: takeDown
          ? reason || 'Taken down by platform administrator for policy violation.'
          : null,
      },
    });

    if (takeDown) {
      await prisma.eventReport.updateMany({
        where: { eventId: updated.id, status: 'OPEN' },
        data: { status: 'RESOLVED' },
      });
    }

    res.json({ event: updated });
  } catch (err) {
    console.error('Admin takedown error:', err);
    res.status(500).json({ error: 'Failed to update event status.' });
  }
});

router.get('/reports', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const reports = await prisma.eventReport.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        event: {
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            organization: { select: { name: true } },
          },
        },
      },
    });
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
    const updated = await prisma.eventReport.update({
      where: { id: String(req.params.id) },
      data: { status },
    });
    res.json({ report: updated });
  } catch (err) {
    console.error('Admin update report error:', err);
    res.status(500).json({ error: 'Failed to update report.' });
  }
});

export default router;
