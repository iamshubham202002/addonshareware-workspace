import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { query, withTransaction } from '../db/client.js';
import { uploadParticipantFiles } from '../middleware/upload.js';
import { sendRegistrationConfirmationEmail } from '../services/email.service.js';
import { generateQrDataUrl } from '../services/qr.service.js';
import { FormField, LandingPageConfig } from '../types/event.js';
import { validateDynamicSubmission } from '../utils/validation.js';

const router = Router();

type PublicTicket = {
  id: string;
  name: string;
  description: string | null;
  quantity: number;
  sortOrder: number;
  _count: { registrations: number };
};

type PublicEvent = Record<string, unknown> & {
  id: string;
  slug: string;
  name: string;
  status: string;
  takenDownReason: string | null;
  maxCapacity: number;
  eventDate: Date;
  startTime: string;
  endTime: string;
  mode: string;
  venue: string;
  registrationStart: Date;
  registrationEnd: Date;
  galleryImages: string;
  formSchema: string;
  organization: { id: string; name: string; logoUrl: string | null; description?: string; isActive: boolean };
  ticketCategories: PublicTicket[];
  _count: { registrations: number };
};

async function loadEventBy(
  column: 'slug' | 'id',
  value: string
): Promise<PublicEvent | null> {
  const [row] = await query<Record<string, unknown>>(
    `SELECT e.*,
       json_build_object(
         'id', o."id", 'name', o."name", 'logoUrl', o."logoUrl",
         'description', o."description", 'isActive', o."isActive"
       ) AS organization,
       (SELECT COUNT(*)::int FROM "Registration" r WHERE r."eventId" = e."id") AS registration_count
     FROM "Event" e JOIN "Organization" o ON o."id" = e."organizationId"
     WHERE e."${column}" = $1`,
    [value]
  );
  if (!row) return null;
  const categories = await query<Record<string, unknown>>(
    `SELECT t.*,
       (SELECT COUNT(*)::int FROM "Registration" r WHERE r."ticketCategoryId" = t."id") AS registration_count
     FROM "TicketCategory" t WHERE t."eventId" = $1 ORDER BY t."sortOrder" ASC`,
    [row.id]
  );
  return {
    ...row,
    organization: row.organization as PublicEvent['organization'],
    ticketCategories: categories.map((ticket) => ({
      ...ticket,
      _count: { registrations: Number(ticket.registration_count) },
    })) as PublicTicket[],
    _count: { registrations: Number(row.registration_count) },
  } as PublicEvent;
}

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
    const formatted = await query<Record<string, unknown>>(
      `SELECT e."id", e."slug", e."name", e."description", e."category", e."eventDate",
        e."startTime", e."endTime", e."mode", e."venue", e."bannerUrl", e."logoUrl",
        e."maxCapacity",
        GREATEST(0, e."maxCapacity" - (SELECT COUNT(*)::int FROM "Registration" r WHERE r."eventId" = e."id"))
          AS "remainingCapacity",
        json_build_object('id', o."id", 'name', o."name", 'logoUrl', o."logoUrl") AS organization
       FROM "Event" e JOIN "Organization" o ON o."id" = e."organizationId"
       WHERE e."status" = 'PUBLISHED' AND o."isActive" = TRUE
       ORDER BY e."eventDate" ASC`
    );

    res.json({ events: formatted });
  } catch (err) {
    console.error('Public events directory error:', err);
    res.status(500).json({ error: 'Failed to load public events.' });
  }
});

router.get('/events/:slug', async (req: Request, res: Response) => {
  try {
    const event = await loadEventBy('slug', String(req.params.slug));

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
        galleryImages: parseJsonSafe<string[]>(String(event.galleryImages), []),
        promoVideoUrl: event.promoVideoUrl,
        status: event.status,
        maxCapacity: event.maxCapacity,
        registrationStart: event.registrationStart,
        registrationEnd: event.registrationEnd,
        landingPageConfig: parseJsonSafe<LandingPageConfig | null>(String(event.landingPageConfig), null),
        formSchema: parseJsonSafe<FormField[]>(String(event.formSchema), []),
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
      const event = await loadEventBy('slug', String(req.params.slug));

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

      // Serialize registrations per event so concurrent requests cannot exceed either limit.
      const created = await withTransaction(async (client) => {
        const { rows: lockedEvents } = await client.query(
          `SELECT e."id", e."maxCapacity", e."status", e."registrationStart",
             e."registrationEnd", o."isActive"
           FROM "Event" e JOIN "Organization" o ON o."id" = e."organizationId"
           WHERE e."id" = $1 FOR UPDATE OF e`,
          [event.id]
        );
        const currentEvent = lockedEvents[0];
        if (!currentEvent || currentEvent.isActive !== true) {
          throw new Error('EVENT_UNAVAILABLE');
        }
        const now = Date.now();
        if (
          currentEvent.status !== 'PUBLISHED' ||
          now < new Date(String(currentEvent.registrationStart)).getTime() ||
          now > new Date(String(currentEvent.registrationEnd)).getTime()
        ) {
          throw new Error('EVENT_UNAVAILABLE');
        }
        const { rows: totals } = await client.query(
          `SELECT
            (SELECT COUNT(*)::int FROM "Registration" WHERE "eventId" = $1) AS total,
            (SELECT COUNT(*)::int FROM "Registration" WHERE "ticketCategoryId" = $2) AS category_total,
            (SELECT "quantity" FROM "TicketCategory" WHERE "id" = $2 AND "eventId" = $1) AS category_quantity`,
          [event.id, targetCategory.id]
        );
        const counts = totals[0];
        if (!counts || Number(counts.total) >= Number(currentEvent.maxCapacity)) {
          throw new Error('EVENT_FULL');
        }
        if (counts.category_quantity === null || Number(counts.category_total) >= Number(counts.category_quantity)) {
          throw new Error('CATEGORY_FULL');
        }
        const { rows } = await client.query(
          `INSERT INTO "Registration" (
            "id", "registrationCode", "eventId", "ticketCategoryId", "participantName",
            "participantEmail", "participantPhone", "formData", "uploadedFiles", "qrPayload"
          ) VALUES (
            gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7, $8, $9
          ) RETURNING "id", "registrationCode"`,
          [
            registrationCode,
            event.id,
            targetCategory.id,
            validation.participantName,
            validation.participantEmail,
            validation.participantPhone,
            JSON.stringify(validation.normalizedData),
            JSON.stringify(uploadedFilesList),
            qrPayload,
          ]
        );
        return rows[0] as { id: string; registrationCode: string };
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

      await query(
        `UPDATE "Registration" SET "emailStatus" = $1, "emailPreviewUrl" = $2 WHERE "id" = $3`,
        [emailResult.status, emailResult.previewUrl || null, created.id]
      );
      const [updatedRegistration] = await query<Record<string, unknown>>(
        `SELECT r.*,
          json_build_object('id', t."id", 'name', t."name", 'description', t."description") AS "ticketCategory",
          json_build_object(
            'id', e."id", 'slug', e."slug", 'name', e."name", 'eventDate', e."eventDate",
            'startTime', e."startTime", 'endTime', e."endTime", 'mode', e."mode", 'venue', e."venue",
            'organization', json_build_object('name', o."name", 'logoUrl', o."logoUrl")
          ) AS event
         FROM "Registration" r
         JOIN "TicketCategory" t ON t."id" = r."ticketCategoryId"
         JOIN "Event" e ON e."id" = r."eventId"
         JOIN "Organization" o ON o."id" = e."organizationId"
         WHERE r."id" = $1`,
        [created.id]
      );
      if (!updatedRegistration) throw new Error('Created registration could not be reloaded.');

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
      if (err instanceof Error && err.message === 'EVENT_UNAVAILABLE') {
        res.status(409).json({ error: 'Registrations are no longer available for this event.' });
        return;
      }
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
    const [registration] = await query<Record<string, unknown>>(
      `SELECT r.*,
        json_build_object('id', t."id", 'name', t."name", 'description', t."description") AS "ticketCategory",
        json_build_object(
          'id', e."id", 'slug', e."slug", 'name', e."name", 'eventDate', e."eventDate",
          'startTime', e."startTime", 'endTime', e."endTime", 'mode', e."mode", 'venue', e."venue",
          'bannerUrl', e."bannerUrl",
          'organization', json_build_object('name', o."name", 'logoUrl', o."logoUrl")
        ) AS event
       FROM "Registration" r
       JOIN "TicketCategory" t ON t."id" = r."ticketCategoryId"
       JOIN "Event" e ON e."id" = r."eventId"
       JOIN "Organization" o ON o."id" = e."organizationId"
       WHERE r."registrationCode" = $1`,
      [String(req.params.code)]
    );

    if (!registration) {
      res.status(404).json({ error: 'Registration ticket not found.' });
      return;
    }

    const qrDataUrl = await generateQrDataUrl(String(registration.qrPayload));

    res.json({
      registration: {
        ...registration,
        formData: parseJsonSafe<Record<string, unknown>>(String(registration.formData), {}),
        uploadedFiles: parseJsonSafe<Array<{ fieldId: string; fieldLabel: string; originalName: string; url: string }>>(
          String(registration.uploadedFiles),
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
    const [event] = await query<{ id: string }>(
      'SELECT "id" FROM "Event" WHERE "slug" = $1',
      [String(req.params.slug)]
    );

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

    const [report] = await query(
      `INSERT INTO "EventReport" ("id", "eventId", "reason", "reporterEmail")
       VALUES (gen_random_uuid()::text, $1, $2, $3) RETURNING *`,
      [event.id, reason, reporterEmail || null]
    );

    res.status(201).json({ report, message: 'Report submitted for administrator review.' });
  } catch (err) {
    console.error('Report event error:', err);
    res.status(500).json({ error: 'Failed to submit report.' });
  }
});

export default router;
