import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { prisma } from '../config/prisma.js';
import { uploadParticipantFiles } from '../middleware/upload.js';
import { sendRegistrationConfirmationEmail } from '../services/email.service.js';
import { generateQrDataUrl } from '../services/qr.service.js';
import { FormField, LandingPageConfig } from '../types/event.js';
import { validateDynamicSubmission } from '../utils/validation.js';

const router = Router();

function parseJsonSafe<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function getRegistrationAvailability(event: {
  status: string;
  maxCapacity: number;
  registrationStart: Date;
  registrationEnd: Date;
  organization: { isActive: boolean };
  _count: { registrations: number };
  ticketCategories: Array<{
    id: string;
    name: string;
    description: string | null;
    quantity: number;
    sortOrder: number;
    _count: { registrations: number };
  }>;
}) {
  const now = new Date();
  const totalRegistered = event._count.registrations;
  const remainingCapacity = Math.max(0, event.maxCapacity - totalRegistered);

  const categories = event.ticketCategories.map((cat) => {
    const registered = cat._count.registrations;
    const categoryRemaining = Math.max(0, cat.quantity - registered);
    // Effective remaining for a category cannot exceed overall remaining capacity
    const effectiveRemaining = Math.min(categoryRemaining, remainingCapacity);
    return {
      id: cat.id,
      name: cat.name,
      description: cat.description,
      quantity: cat.quantity,
      registered,
      remainingSeats: effectiveRemaining,
      isSoldOut: effectiveRemaining <= 0,
    };
  });

  let isOpen = true;
  let closedReason: string | null = null;

  if (!event.organization.isActive) {
    isOpen = false;
    closedReason = 'This organizer account is currently inactive.';
  } else if (event.status === 'TAKEN_DOWN') {
    isOpen = false;
    closedReason = 'This event has been taken down by platform administration.';
  } else if (event.status === 'CANCELLED') {
    isOpen = false;
    closedReason = 'This event has been cancelled by the organizer.';
  } else if (event.status === 'CLOSED') {
    isOpen = false;
    closedReason = 'Registrations have been closed by the organizer.';
  } else if (event.status !== 'PUBLISHED') {
    isOpen = false;
    closedReason = 'This event is not published yet.';
  } else if (now < event.registrationStart) {
    isOpen = false;
    closedReason = `Registrations open on ${event.registrationStart.toLocaleString()}.`;
  } else if (now > event.registrationEnd) {
    isOpen = false;
    closedReason = 'The registration deadline has passed.';
  } else if (remainingCapacity <= 0) {
    isOpen = false;
    closedReason = 'All seats for this event are full.';
  }

  return {
    isOpen,
    closedReason,
    totalRegistered,
    remainingCapacity,
    categories,
  };
}

router.get('/events', async (_req: Request, res: Response) => {
  try {
    const events = await prisma.event.findMany({
      where: {
        status: 'PUBLISHED',
        organization: { isActive: true },
      },
      orderBy: { eventDate: 'asc' },
      include: {
        organization: { select: { id: true, name: true, logoUrl: true } },
        ticketCategories: {
          orderBy: { sortOrder: 'asc' },
          include: { _count: { select: { registrations: true } } },
        },
        _count: { select: { registrations: true } },
      },
    });

    const formatted = events.map((ev) => ({
      id: ev.id,
      slug: ev.slug,
      name: ev.name,
      description: ev.description,
      category: ev.category,
      eventDate: ev.eventDate,
      startTime: ev.startTime,
      endTime: ev.endTime,
      mode: ev.mode,
      venue: ev.venue,
      bannerUrl: ev.bannerUrl,
      logoUrl: ev.logoUrl,
      maxCapacity: ev.maxCapacity,
      remainingCapacity: Math.max(0, ev.maxCapacity - ev._count.registrations),
      organization: ev.organization,
    }));

    res.json({ events: formatted });
  } catch (err) {
    console.error('Public events directory error:', err);
    res.status(500).json({ error: 'Failed to load public events.' });
  }
});

router.get('/events/:slug', async (req: Request, res: Response) => {
  try {
    const event = await prisma.event.findUnique({
      where: { slug: String(req.params.slug) },
      include: {
        organization: {
          select: { id: true, name: true, logoUrl: true, description: true, isActive: true },
        },
        ticketCategories: {
          orderBy: { sortOrder: 'asc' },
          include: { _count: { select: { registrations: true } } },
        },
        _count: { select: { registrations: true } },
      },
    });

    if (!event) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    if (event.status === 'DRAFT') {
      res.status(404).json({ error: 'This event is not published.' });
      return;
    }

    if (event.status === 'TAKEN_DOWN' || !event.organization.isActive) {
      res.status(410).json({
        error: event.takenDownReason || 'This event page is currently unavailable.',
      });
      return;
    }

    const availability = getRegistrationAvailability(event);

    res.json({
      event: {
        id: event.id,
        slug: event.slug,
        name: event.name,
        description: event.description,
        category: event.category,
        eventDate: event.eventDate,
        startTime: event.startTime,
        endTime: event.endTime,
        mode: event.mode,
        venue: event.venue,
        organizerDetails: event.organizerDetails,
        contactEmail: event.contactEmail,
        contactPhone: event.contactPhone,
        bannerUrl: event.bannerUrl,
        logoUrl: event.logoUrl,
        galleryImages: parseJsonSafe<string[]>(event.galleryImages, []),
        promoVideoUrl: event.promoVideoUrl,
        status: event.status,
        maxCapacity: event.maxCapacity,
        registrationStart: event.registrationStart,
        registrationEnd: event.registrationEnd,
        landingPageConfig: parseJsonSafe<LandingPageConfig | null>(event.landingPageConfig, null),
        formSchema: parseJsonSafe<FormField[]>(event.formSchema, []),
        organization: event.organization,
      },
      availability,
    });
  } catch (err) {
    console.error('Public event detail error:', err);
    res.status(500).json({ error: 'Failed to load event.' });
  }
});

router.post(
  '/events/:slug/register',
  uploadParticipantFiles.any(),
  async (req: Request, res: Response) => {
    try {
      const event = await prisma.event.findUnique({
        where: { slug: String(req.params.slug) },
        include: {
          organization: { select: { id: true, name: true, isActive: true } },
          ticketCategories: {
            orderBy: { sortOrder: 'asc' },
            include: { _count: { select: { registrations: true } } },
          },
          _count: { select: { registrations: true } },
        },
      });

      if (!event) {
        res.status(404).json({ error: 'Event not found.' });
        return;
      }

      const availability = getRegistrationAvailability(event);
      if (!availability.isOpen) {
        res.status(400).json({ error: availability.closedReason || 'Registrations are closed.' });
        return;
      }

      const ticketCategoryId = String(req.body.ticketCategoryId || '').trim();
      if (!ticketCategoryId) {
        res.status(400).json({ error: 'Please select a ticket category.' });
        return;
      }

      const targetCategory = event.ticketCategories.find((c) => c.id === ticketCategoryId);
      if (!targetCategory) {
        res.status(400).json({ error: 'Invalid ticket category selected.' });
        return;
      }

      let rawValues: Record<string, unknown> = {};
      if (typeof req.body.formData === 'string') {
        rawValues = parseJsonSafe<Record<string, unknown>>(req.body.formData, {});
      } else if (req.body.formData && typeof req.body.formData === 'object') {
        rawValues = req.body.formData as Record<string, unknown>;
      } else {
        rawValues = req.body as Record<string, unknown>;
      }

      const formSchema = parseJsonSafe<FormField[]>(event.formSchema, []);
      const files = (req.files as Express.Multer.File[]) || [];
      const uploadedFilesByFieldId: Record<string, { originalName: string; url: string }> = {};
      const uploadedFilesList: Array<{
        fieldId: string;
        fieldLabel: string;
        originalName: string;
        url: string;
      }> = [];

      for (const file of files) {
        const fieldId = file.fieldname.replace(/^file_/, '');
        const matchedField = formSchema.find((f) => f.id === fieldId);
        const url = `/uploads/${file.filename}`;
        uploadedFilesByFieldId[fieldId] = {
          originalName: file.originalname,
          url,
        };
        uploadedFilesList.push({
          fieldId,
          fieldLabel: matchedField?.label || fieldId,
          originalName: file.originalname,
          url,
        });
      }

      const validation = validateDynamicSubmission(formSchema, rawValues, uploadedFilesByFieldId);
      if (!validation.valid) {
        const firstMsg = Object.values(validation.errors)[0] || 'Please check the form inputs.';
        res.status(400).json({
          error: firstMsg,
          fieldErrors: validation.errors,
        });
        return;
      }

      const year = new Date().getFullYear();
      const randomHex = crypto.randomBytes(3).toString('hex').toUpperCase();
      const registrationCode = `REG-${year}-${randomHex}`;
      const qrPayload = JSON.stringify({
        code: registrationCode,
        eventId: event.id,
        eventSlug: event.slug,
        ticket: targetCategory.name,
        attendee: validation.participantName,
      });

      // Atomic seat capacity check inside SQLite transaction
      const created = await prisma.$transaction(async (tx) => {
        const totalRegs = await tx.registration.count({ where: { eventId: event.id } });
        if (totalRegs >= event.maxCapacity) {
          throw new Error('EVENT_FULL');
        }

        const catRegs = await tx.registration.count({
          where: { ticketCategoryId: targetCategory.id },
        });
        if (catRegs >= targetCategory.quantity) {
          throw new Error('CATEGORY_FULL');
        }

        return tx.registration.create({
          data: {
            registrationCode,
            eventId: event.id,
            ticketCategoryId: targetCategory.id,
            participantName: validation.participantName,
            participantEmail: validation.participantEmail,
            participantPhone: validation.participantPhone,
            formData: JSON.stringify(validation.normalizedData),
            uploadedFiles: JSON.stringify(uploadedFilesList),
            qrPayload,
          },
        });
      });

      const emailResult = await sendRegistrationConfirmationEmail({
        to: validation.participantEmail,
        participantName: validation.participantName,
        registrationCode: created.registrationCode,
        eventName: event.name,
        eventDate: event.eventDate,
        startTime: event.startTime,
        endTime: event.endTime,
        venue: event.venue,
        mode: event.mode,
        ticketCategoryName: targetCategory.name,
        organizationName: event.organization.name,
        qrPayload,
      });

      const updatedRegistration = await prisma.registration.update({
        where: { id: created.id },
        data: {
          emailStatus: emailResult.status,
          emailPreviewUrl: emailResult.previewUrl || null,
        },
        include: {
          ticketCategory: { select: { id: true, name: true, description: true } },
          event: {
            select: {
              id: true,
              slug: true,
              name: true,
              eventDate: true,
              startTime: true,
              endTime: true,
              mode: true,
              venue: true,
              organization: { select: { name: true, logoUrl: true } },
            },
          },
        },
      });

      const qrDataUrl = await generateQrDataUrl(qrPayload);

      res.status(201).json({
        registration: {
          ...updatedRegistration,
          formData: validation.normalizedData,
          uploadedFiles: uploadedFilesList,
          qrDataUrl,
        },
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'EVENT_FULL') {
        res.status(409).json({ error: 'Sorry, all seats for this event have just filled up.' });
        return;
      }
      if (err instanceof Error && err.message === 'CATEGORY_FULL') {
        res
          .status(409)
          .json({ error: 'Sorry, the selected ticket category has just sold out.' });
        return;
      }
      console.error('Registration submit error:', err);
      res.status(500).json({ error: 'Failed to complete registration.' });
    }
  }
);

router.get('/registrations/:code', async (req: Request, res: Response) => {
  try {
    const registration = await prisma.registration.findUnique({
      where: { registrationCode: String(req.params.code) },
      include: {
        ticketCategory: { select: { id: true, name: true, description: true } },
        event: {
          select: {
            id: true,
            slug: true,
            name: true,
            eventDate: true,
            startTime: true,
            endTime: true,
            mode: true,
            venue: true,
            bannerUrl: true,
            organization: { select: { name: true, logoUrl: true } },
          },
        },
      },
    });

    if (!registration) {
      res.status(404).json({ error: 'Registration ticket not found.' });
      return;
    }

    const qrDataUrl = await generateQrDataUrl(registration.qrPayload);

    res.json({
      registration: {
        ...registration,
        formData: parseJsonSafe<Record<string, unknown>>(registration.formData, {}),
        uploadedFiles: parseJsonSafe<Array<{ fieldId: string; fieldLabel: string; originalName: string; url: string }>>(
          registration.uploadedFiles,
          []
        ),
        qrDataUrl,
      },
    });
  } catch (err) {
    console.error('Get registration ticket error:', err);
    res.status(500).json({ error: 'Failed to load ticket.' });
  }
});

router.post('/events/:slug/report', async (req: Request, res: Response) => {
  try {
    const event = await prisma.event.findUnique({
      where: { slug: String(req.params.slug) },
      select: { id: true },
    });

    if (!event) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    const reason = String(req.body.reason || '').trim();
    const reporterEmail = String(req.body.reporterEmail || '').trim();
    if (reason.length < 5) {
      res.status(400).json({ error: 'Please describe the reason (at least 5 characters).' });
      return;
    }

    const report = await prisma.eventReport.create({
      data: {
        eventId: event.id,
        reason,
        reporterEmail: reporterEmail || null,
      },
    });

    res.status(201).json({ report, message: 'Report submitted for administrator review.' });
  } catch (err) {
    console.error('Report event error:', err);
    res.status(500).json({ error: 'Failed to submit report.' });
  }
});

export default router;
