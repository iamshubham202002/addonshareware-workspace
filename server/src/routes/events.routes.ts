import { Router, Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { requireOrg } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';
import {
  createDefaultFormSchema,
  createDefaultLandingPageConfig,
  FormField,
  LandingPageConfig,
} from '../types/event.js';
import { generateUniqueSlug } from '../utils/slug.js';
import { eventInputSchema, ticketCategoryInputSchema } from '../utils/validation.js';

const router = Router();
router.use(requireOrg);

async function getOwnedEvent(eventId: string, orgId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      ticketCategories: {
        orderBy: { sortOrder: 'asc' },
        include: { _count: { select: { registrations: true } } },
      },
      _count: { select: { registrations: true } },
    },
  });

  if (!event) {
    return { errorStatus: 404 as const, error: 'Event not found.', event: null };
  }
  if (event.organizationId !== orgId) {
    return {
      errorStatus: 403 as const,
      error: 'Access denied: you can only manage your own organization events.',
      event: null,
    };
  }
  return { errorStatus: null, error: null, event };
}

function parseJsonSafe<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function serializeEvent(event: NonNullable<Awaited<ReturnType<typeof getOwnedEvent>>['event']>) {
  return {
    ...event,
    galleryImages: parseJsonSafe<string[]>(event.galleryImages, []),
    landingPageConfig: parseJsonSafe<LandingPageConfig | null>(event.landingPageConfig, null),
    formSchema: parseJsonSafe<FormField[]>(event.formSchema, []),
  };
}

function escapeCsvCell(value: unknown): string {
  const str =
    Array.isArray(value)
      ? value.join('; ')
      : value === null || value === undefined
        ? ''
        : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const events = await prisma.event.findMany({
      where: { organizationId: req.org!.id },
      orderBy: { createdAt: 'desc' },
      include: {
        ticketCategories: {
          orderBy: { sortOrder: 'asc' },
          include: { _count: { select: { registrations: true } } },
        },
        _count: { select: { registrations: true } },
      },
    });
    res.json({ events: events.map(serializeEvent) });
  } catch (err) {
    console.error('List events error:', err);
    res.status(500).json({ error: 'Failed to load events.' });
  }
});

router.post(
  '/',
  uploadImage.fields([
    { name: 'banner', maxCount: 1 },
    { name: 'logo', maxCount: 1 },
    { name: 'gallery', maxCount: 8 },
  ]),
  async (req: Request, res: Response) => {
    try {
      const parsed = eventInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.errors[0]?.message || 'Invalid event data.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const data = parsed.data;
      const regStart = new Date(data.registrationStart);
      const regEnd = new Date(data.registrationEnd);
      const eventDate = new Date(data.eventDate);

      if (Number.isNaN(eventDate.getTime()) || Number.isNaN(regStart.getTime()) || Number.isNaN(regEnd.getTime())) {
        res.status(400).json({ error: 'Invalid date format provided.' });
        return;
      }
      if (regEnd <= regStart) {
        res.status(400).json({ error: 'Registration end date must be after registration start date.' });
        return;
      }

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const bannerUrl = files?.banner?.[0] ? `/uploads/${files.banner[0].filename}` : (req.body.bannerUrl || null);
      const logoUrl = files?.logo?.[0] ? `/uploads/${files.logo[0].filename}` : (req.body.logoUrl || null);
      const uploadedGallery = (files?.gallery || []).map((f) => `/uploads/${f.filename}`);

      const slug = await generateUniqueSlug(data.slug || data.name);
      const landingConfig = createDefaultLandingPageConfig({
        name: data.name,
        description: data.description,
        venue: data.venue,
        organizerDetails: data.organizerDetails,
        contactEmail: data.contactEmail,
        contactPhone: data.contactPhone,
      });
      const formSchema = createDefaultFormSchema();

      const created = await prisma.event.create({
        data: {
          organizationId: req.org!.id,
          slug,
          name: data.name,
          description: data.description,
          category: data.category,
          eventDate,
          startTime: data.startTime,
          endTime: data.endTime,
          mode: data.mode,
          venue: data.venue,
          organizerDetails: data.organizerDetails,
          contactEmail: data.contactEmail,
          contactPhone: data.contactPhone,
          bannerUrl,
          logoUrl,
          galleryImages: JSON.stringify(uploadedGallery),
          promoVideoUrl: data.promoVideoUrl || null,
          maxCapacity: data.maxCapacity,
          registrationStart: regStart,
          registrationEnd: regEnd,
          landingPageConfig: JSON.stringify(landingConfig),
          formSchema: JSON.stringify(formSchema),
          ticketCategories: {
            create: [
              {
                name: 'General Admission',
                description: 'Standard free entry pass',
                quantity: data.maxCapacity,
                sortOrder: 0,
              },
            ],
          },
        },
        include: {
          ticketCategories: {
            orderBy: { sortOrder: 'asc' },
            include: { _count: { select: { registrations: true } } },
          },
          _count: { select: { registrations: true } },
        },
      });

      res.status(201).json({ event: serializeEvent(created) });
    } catch (err) {
      console.error('Create event error:', err);
      res.status(500).json({ error: 'Failed to create event.' });
    }
  }
);

router.get('/:id', async (req: Request, res: Response) => {
  const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
  if (!event) {
    res.status(errorStatus!).json({ error });
    return;
  }
  res.json({ event: serializeEvent(event) });
});

router.put(
  '/:id',
  uploadImage.fields([
    { name: 'banner', maxCount: 1 },
    { name: 'logo', maxCount: 1 },
    { name: 'gallery', maxCount: 8 },
  ]),
  async (req: Request, res: Response) => {
    try {
      const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
      if (!event) {
        res.status(errorStatus!).json({ error });
        return;
      }

      const parsed = eventInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.errors[0]?.message || 'Invalid event data.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const data = parsed.data;
      const regStart = new Date(data.registrationStart);
      const regEnd = new Date(data.registrationEnd);
      const eventDate = new Date(data.eventDate);

      if (regEnd <= regStart) {
        res.status(400).json({ error: 'Registration end date must be after start date.' });
        return;
      }

      if (data.maxCapacity < event._count.registrations) {
        res.status(400).json({
          error: `Max capacity cannot be less than current registrations (${event._count.registrations}).`,
        });
        return;
      }

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const bannerUrl = files?.banner?.[0]
        ? `/uploads/${files.banner[0].filename}`
        : req.body.keepBanner === 'false'
          ? null
          : event.bannerUrl;
      const logoUrl = files?.logo?.[0]
        ? `/uploads/${files.logo[0].filename}`
        : req.body.keepLogo === 'false'
          ? null
          : event.logoUrl;

      let existingGallery = parseJsonSafe<string[]>(event.galleryImages, []);
      if (typeof req.body.existingGallery === 'string') {
        existingGallery = parseJsonSafe<string[]>(req.body.existingGallery, existingGallery);
      }
      const newGallery = (files?.gallery || []).map((f) => `/uploads/${f.filename}`);
      const mergedGallery = [...existingGallery, ...newGallery];

      const slug =
        data.slug && data.slug !== event.slug
          ? await generateUniqueSlug(data.slug, event.id)
          : event.slug;

      const updated = await prisma.event.update({
        where: { id: event.id },
        data: {
          slug,
          name: data.name,
          description: data.description,
          category: data.category,
          eventDate,
          startTime: data.startTime,
          endTime: data.endTime,
          mode: data.mode,
          venue: data.venue,
          organizerDetails: data.organizerDetails,
          contactEmail: data.contactEmail,
          contactPhone: data.contactPhone,
          bannerUrl,
          logoUrl,
          galleryImages: JSON.stringify(mergedGallery),
          promoVideoUrl: data.promoVideoUrl || null,
          maxCapacity: data.maxCapacity,
          registrationStart: regStart,
          registrationEnd: regEnd,
        },
        include: {
          ticketCategories: {
            orderBy: { sortOrder: 'asc' },
            include: { _count: { select: { registrations: true } } },
          },
          _count: { select: { registrations: true } },
        },
      });

      res.json({ event: serializeEvent(updated) });
    } catch (err) {
      console.error('Update event error:', err);
      res.status(500).json({ error: 'Failed to update event.' });
    }
  }
);

router.put('/:id/landing-page', async (req: Request, res: Response) => {
  try {
    const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
    if (!event) {
      res.status(errorStatus!).json({ error });
      return;
    }

    const config = req.body.landingPageConfig as LandingPageConfig | undefined;
    if (!config || !config.templateId || !Array.isArray(config.sections)) {
      res.status(400).json({ error: 'Invalid landing page configuration.' });
      return;
    }

    const updated = await prisma.event.update({
      where: { id: event.id },
      data: {
        landingPageConfig: JSON.stringify(config),
      },
      include: {
        ticketCategories: {
          orderBy: { sortOrder: 'asc' },
          include: { _count: { select: { registrations: true } } },
        },
        _count: { select: { registrations: true } },
      },
    });

    res.json({ event: serializeEvent(updated) });
  } catch (err) {
    console.error('Update landing page error:', err);
    res.status(500).json({ error: 'Failed to save landing page configuration.' });
  }
});

router.put('/:id/form-schema', async (req: Request, res: Response) => {
  try {
    const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
    if (!event) {
      res.status(errorStatus!).json({ error });
      return;
    }

    const formSchema = req.body.formSchema as FormField[] | undefined;
    if (!Array.isArray(formSchema) || formSchema.length === 0) {
      res.status(400).json({ error: 'Registration form must have at least one field.' });
      return;
    }

    const hasEmailOrName = formSchema.some((f) => f.label.trim().length > 0);
    if (!hasEmailOrName) {
      res.status(400).json({ error: 'Every form field must have a label.' });
      return;
    }

    const updated = await prisma.event.update({
      where: { id: event.id },
      data: {
        formSchema: JSON.stringify(formSchema),
      },
      include: {
        ticketCategories: {
          orderBy: { sortOrder: 'asc' },
          include: { _count: { select: { registrations: true } } },
        },
        _count: { select: { registrations: true } },
      },
    });

    res.json({ event: serializeEvent(updated) });
  } catch (err) {
    console.error('Update form schema error:', err);
    res.status(500).json({ error: 'Failed to save registration form.' });
  }
});

router.put('/:id/tickets', async (req: Request, res: Response) => {
  try {
    const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
    if (!event) {
      res.status(errorStatus!).json({ error });
      return;
    }

    const rawCategories = req.body.ticketCategories;
    const maxCapacity =
      req.body.maxCapacity !== undefined ? Number(req.body.maxCapacity) : event.maxCapacity;

    if (!Array.isArray(rawCategories) || rawCategories.length === 0) {
      res.status(400).json({ error: 'At least one ticket category is required.' });
      return;
    }

    if (!Number.isInteger(maxCapacity) || maxCapacity < event._count.registrations) {
      res.status(400).json({
        error: `Max event capacity must be at least ${Math.max(1, event._count.registrations)}.`,
      });
      return;
    }

    const validatedCategories: Array<{
      id?: string;
      name: string;
      description: string;
      quantity: number;
      sortOrder: number;
    }> = [];
    for (let i = 0; i < rawCategories.length; i++) {
      const parsed = ticketCategoryInputSchema.safeParse(rawCategories[i]);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.errors[0]?.message || `Invalid ticket category at position ${i + 1}.`,
        });
        return;
      }
      validatedCategories.push({ ...parsed.data, sortOrder: i });
    }

    // Enforce existing category registration counts cannot be violated
    const existingById = new Map(event.ticketCategories.map((c) => [c.id, c]));
    const incomingIds = new Set(
      validatedCategories.map((c) => c.id).filter((id): id is string => Boolean(id))
    );

    for (const existing of event.ticketCategories) {
      if (!incomingIds.has(existing.id) && existing._count.registrations > 0) {
        res.status(400).json({
          error: `Cannot remove "${existing.name}" because ${existing._count.registrations} participant(s) already registered for it.`,
        });
        return;
      }
    }

    for (const cat of validatedCategories) {
      if (cat.id && existingById.has(cat.id)) {
        const regCount = existingById.get(cat.id)!._count.registrations;
        if (cat.quantity < regCount) {
          res.status(400).json({
            error: `"${cat.name}" quantity cannot be less than ${regCount} existing registration(s).`,
          });
          return;
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.event.update({
        where: { id: event.id },
        data: { maxCapacity },
      });

      for (const existing of event.ticketCategories) {
        if (!incomingIds.has(existing.id)) {
          await tx.ticketCategory.delete({ where: { id: existing.id } });
        }
      }

      for (const cat of validatedCategories) {
        if (cat.id && existingById.has(cat.id)) {
          await tx.ticketCategory.update({
            where: { id: cat.id },
            data: {
              name: cat.name,
              description: cat.description || '',
              quantity: cat.quantity,
              sortOrder: cat.sortOrder,
            },
          });
        } else {
          await tx.ticketCategory.create({
            data: {
              eventId: event.id,
              name: cat.name,
              description: cat.description || '',
              quantity: cat.quantity,
              sortOrder: cat.sortOrder,
            },
          });
        }
      }
    });

    const refreshed = await getOwnedEvent(event.id, req.org!.id);
    res.json({ event: serializeEvent(refreshed.event!) });
  } catch (err) {
    console.error('Update tickets error:', err);
    res.status(500).json({ error: 'Failed to update ticket categories.' });
  }
});

router.patch('/:id/status', async (req: Request, res: Response) => {
  try {
    const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
    if (!event) {
      res.status(errorStatus!).json({ error });
      return;
    }

    if (event.status === 'TAKEN_DOWN') {
      res.status(403).json({
        error: 'This event was taken down by platform administration and cannot change status.',
      });
      return;
    }

    const allowed = ['DRAFT', 'PUBLISHED', 'CLOSED', 'CANCELLED'];
    const nextStatus = String(req.body.status || '').toUpperCase();
    if (!allowed.includes(nextStatus)) {
      res.status(400).json({ error: `Status must be one of: ${allowed.join(', ')}` });
      return;
    }

    const updated = await prisma.event.update({
      where: { id: event.id },
      data: { status: nextStatus },
      include: {
        ticketCategories: {
          orderBy: { sortOrder: 'asc' },
          include: { _count: { select: { registrations: true } } },
        },
        _count: { select: { registrations: true } },
      },
    });

    res.json({ event: serializeEvent(updated) });
  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({ error: 'Failed to update event status.' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
    if (!event) {
      res.status(errorStatus!).json({ error });
      return;
    }

    await prisma.event.delete({ where: { id: event.id } });
    res.json({ message: 'Event deleted successfully.' });
  } catch (err) {
    console.error('Delete event error:', err);
    res.status(500).json({ error: 'Failed to delete event.' });
  }
});

router.get('/:id/dashboard', async (req: Request, res: Response) => {
  try {
    const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
    if (!event) {
      res.status(errorStatus!).json({ error });
      return;
    }

    const registrations = await prisma.registration.findMany({
      where: { eventId: event.id },
      select: { id: true, ticketCategoryId: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const totalRegistrations = registrations.length;
    const seatsRemaining = Math.max(0, event.maxCapacity - totalRegistrations);

    const categoryBreakdown = event.ticketCategories.map((cat) => {
      const count = cat._count.registrations;
      return {
        id: cat.id,
        name: cat.name,
        quantity: cat.quantity,
        registered: count,
        remaining: Math.max(0, cat.quantity - count),
      };
    });

    // Registrations over time grouped by YYYY-MM-DD
    const byDay = new Map<string, number>();
    for (const reg of registrations) {
      const dateKey = reg.createdAt.toISOString().slice(0, 10);
      byDay.set(dateKey, (byDay.get(dateKey) || 0) + 1);
    }
    const registrationsOverTime = Array.from(byDay.entries()).map(([date, count]) => ({
      date,
      count,
    }));

    res.json({
      event: serializeEvent(event),
      stats: {
        totalRegistrations,
        maxCapacity: event.maxCapacity,
        seatsRemaining,
        categoryBreakdown,
        registrationsOverTime,
      },
    });
  } catch (err) {
    console.error('Event dashboard error:', err);
    res.status(500).json({ error: 'Failed to load event analytics.' });
  }
});

router.get('/:id/registrations', async (req: Request, res: Response) => {
  try {
    const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
    if (!event) {
      res.status(errorStatus!).json({ error });
      return;
    }

    const search = String(req.query.q || '').trim().toLowerCase();
    const ticketCategoryId = String(req.query.ticketCategoryId || '').trim();
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();

    const where: Record<string, unknown> = { eventId: event.id };
    if (ticketCategoryId) {
      where.ticketCategoryId = ticketCategoryId;
    }
    if (dateFrom || dateTo) {
      const createdAt: Record<string, Date> = {};
      if (dateFrom) createdAt.gte = new Date(`${dateFrom}T00:00:00.000Z`);
      if (dateTo) createdAt.lte = new Date(`${dateTo}T23:59:59.999Z`);
      where.createdAt = createdAt;
    }

    const rows = await prisma.registration.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        ticketCategory: { select: { id: true, name: true } },
      },
    });

    const filtered = search
      ? rows.filter(
          (r) =>
            r.participantName.toLowerCase().includes(search) ||
            r.participantEmail.toLowerCase().includes(search) ||
            r.participantPhone.toLowerCase().includes(search) ||
            r.registrationCode.toLowerCase().includes(search)
        )
      : rows;

    const registrations = filtered.map((r) => ({
      ...r,
      formData: parseJsonSafe<Record<string, unknown>>(r.formData, {}),
      uploadedFiles: parseJsonSafe<Array<{ fieldId: string; fieldLabel: string; originalName: string; url: string }>>(
        r.uploadedFiles,
        []
      ),
    }));

    res.json({ registrations });
  } catch (err) {
    console.error('List registrations error:', err);
    res.status(500).json({ error: 'Failed to load participants.' });
  }
});

router.get('/:id/registrations/export', async (req: Request, res: Response) => {
  try {
    const { errorStatus, error, event } = await getOwnedEvent(String(req.params.id), req.org!.id);
    if (!event) {
      res.status(errorStatus!).json({ error });
      return;
    }

    const formSchema = parseJsonSafe<FormField[]>(event.formSchema, []);
    const rows = await prisma.registration.findMany({
      where: { eventId: event.id },
      orderBy: { createdAt: 'desc' },
      include: { ticketCategory: { select: { name: true } } },
    });

    const baseHeaders = [
      'Registration ID',
      'Ticket Category',
      'Participant Name',
      'Participant Email',
      'Participant Phone',
      'Registered At',
    ];
    const dynamicHeaders = formSchema.map((f) => f.label);
    const allHeaders = [...baseHeaders, ...dynamicHeaders];

    const lines = [allHeaders.map(escapeCsvCell).join(',')];

    for (const row of rows) {
      const answers = parseJsonSafe<Record<string, unknown>>(row.formData, {});
      const baseValues = [
        row.registrationCode,
        row.ticketCategory.name,
        row.participantName,
        row.participantEmail,
        row.participantPhone,
        row.createdAt.toISOString(),
      ];
      const dynamicValues = formSchema.map((f) => answers[f.id] ?? '');
      lines.push([...baseValues, ...dynamicValues].map(escapeCsvCell).join(','));
    }

    const csvContent = lines.join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${event.slug}-participants.csv"`
    );
    res.send(csvContent);
  } catch (err) {
    console.error('Export CSV error:', err);
    res.status(500).json({ error: 'Failed to export CSV.' });
  }
});

export default router;
