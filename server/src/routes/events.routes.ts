import { Router, Request, Response } from 'express';
import { query, withTransaction } from '../db/client.js';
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

type TicketRecord = {
  id: string;
  name: string;
  description: string | null;
  quantity: number;
  sortOrder: number;
  _count: { registrations: number };
};

type EventRecord = Record<string, unknown> & {
  id: string;
  organizationId: string;
  slug: string;
  galleryImages: string;
  landingPageConfig: string;
  formSchema: string;
  maxCapacity: number;
  status: string;
  eventDate: Date;
  _count: { registrations: number };
  ticketCategories: TicketRecord[];
};

async function getOwnedEvent(eventId: string, orgId: string) {
  const [eventRow] = await query<Record<string, unknown>>(
    `SELECT e.*,
       (SELECT COUNT(*)::int FROM "Registration" r WHERE r."eventId" = e."id") AS registration_count
     FROM "Event" e WHERE e."id" = $1`,
    [eventId]
  );
  const event = eventRow
    ? ({
        ...eventRow,
        _count: { registrations: Number(eventRow.registration_count) },
        ticketCategories: await query<Record<string, unknown>>(
          `SELECT t.*,
             (SELECT COUNT(*)::int FROM "Registration" r WHERE r."ticketCategoryId" = t."id") AS registration_count
           FROM "TicketCategory" t WHERE t."eventId" = $1 ORDER BY t."sortOrder" ASC`,
          [eventId]
        ).then((rows) =>
          rows.map((row) => ({
            ...row,
            _count: { registrations: Number(row.registration_count) },
          })) as TicketRecord[]
        ),
      } as EventRecord)
    : null;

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

async function updateEventFields(
  eventId: string,
  fields: Record<string, unknown>
): Promise<void> {
  const allowedColumns = new Set([
    'slug', 'name', 'description', 'category', 'eventDate', 'startTime', 'endTime',
    'mode', 'venue', 'organizerDetails', 'contactEmail', 'contactPhone', 'bannerUrl',
    'logoUrl', 'galleryImages', 'promoVideoUrl', 'maxCapacity', 'registrationStart',
    'registrationEnd', 'landingPageConfig', 'formSchema', 'status', 'takenDownReason',
  ]);
  const entries = Object.entries(fields);
  if (entries.some(([column]) => !allowedColumns.has(column))) {
    throw new Error('Unsupported event update field.');
  }
  const values = entries.map(([, value]) => value);
  const assignments = entries.map(([column], index) => `"${column}" = $${index + 1}`);
  assignments.push('"updatedAt" = NOW()');
  values.push(eventId);
  const [updated] = await query<{ id: string }>(
    `UPDATE "Event" SET ${assignments.join(', ')} WHERE "id" = $${values.length} RETURNING "id"`,
    values
  );
  if (!updated) throw new Error('Event not found during update.');
}

function parseJsonSafe<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function serializeEvent(event: EventRecord) {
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
    const eventRows = await query<Record<string, unknown>>(
      `SELECT e.*,
        (SELECT COUNT(*)::int FROM "Registration" r WHERE r."eventId" = e."id") AS registration_count,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', t."id", 'eventId', t."eventId", 'name', t."name",
            'description', t."description", 'quantity', t."quantity", 'sortOrder', t."sortOrder",
            '_count', json_build_object('registrations',
              (SELECT COUNT(*)::int FROM "Registration" tr WHERE tr."ticketCategoryId" = t."id"))
          ) ORDER BY t."sortOrder")
          FROM "TicketCategory" t WHERE t."eventId" = e."id"
        ), '[]'::json) AS ticket_categories
       FROM "Event" e WHERE e."organizationId" = $1 ORDER BY e."createdAt" DESC`,
      [req.org!.id]
    );
    res.json({
      events: eventRows.map((row) =>
        serializeEvent({
          ...row,
          _count: { registrations: Number(row.registration_count) },
          ticketCategories: row.ticket_categories as TicketRecord[],
        } as EventRecord)
      ),
    });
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

      const created = await withTransaction(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO "Event" (
            "id", "organizationId", "slug", "name", "description", "category", "eventDate",
            "startTime", "endTime", "mode", "venue", "organizerDetails", "contactEmail",
            "contactPhone", "bannerUrl", "logoUrl", "galleryImages", "promoVideoUrl",
            "maxCapacity", "registrationStart", "registrationEnd", "landingPageConfig", "formSchema",
            "updatedAt"
          ) VALUES (
            gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
            $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, NOW()
          ) RETURNING "id"`,
          [
            req.org!.id, slug, data.name, data.description, data.category, eventDate,
            data.startTime, data.endTime, data.mode, data.venue, data.organizerDetails,
            data.contactEmail, data.contactPhone, bannerUrl, logoUrl, JSON.stringify(uploadedGallery),
            data.promoVideoUrl || null, data.maxCapacity, regStart, regEnd,
            JSON.stringify(landingConfig), JSON.stringify(formSchema),
          ]
        );
        const id = rows[0]?.id;
        if (typeof id !== 'string') throw new Error('Event insert returned no id.');
        await client.query(
          `INSERT INTO "TicketCategory" (
            "id", "eventId", "name", "description", "quantity", "sortOrder", "updatedAt"
           ) VALUES (gen_random_uuid()::text, $1, 'General Admission', 'Standard free entry pass', $2, 0, NOW())`,
          [id, data.maxCapacity]
        );
        return id;
      });
      const refreshed = await getOwnedEvent(created, req.org!.id);
      if (!refreshed.event) throw new Error('Created event could not be reloaded.');
      res.status(201).json({ event: serializeEvent(refreshed.event) });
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

      await updateEventFields(event.id, {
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
      });
      const { event: updated } = await getOwnedEvent(event.id, req.org!.id);
      if (!updated) throw new Error('Updated event could not be reloaded.');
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

    await updateEventFields(event.id, { landingPageConfig: JSON.stringify(config) });
    const { event: updated } = await getOwnedEvent(event.id, req.org!.id);
    if (!updated) throw new Error('Updated event could not be reloaded.');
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

    await updateEventFields(event.id, { formSchema: JSON.stringify(formSchema) });
    const { event: updated } = await getOwnedEvent(event.id, req.org!.id);
    if (!updated) throw new Error('Updated event could not be reloaded.');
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

    await withTransaction(async (client) => {
      await client.query(
        'UPDATE "Event" SET "maxCapacity" = $1, "updatedAt" = NOW() WHERE "id" = $2',
        [maxCapacity, event.id]
      );

      for (const existing of event.ticketCategories) {
        if (!incomingIds.has(existing.id)) {
          await client.query('DELETE FROM "TicketCategory" WHERE "id" = $1', [existing.id]);
        }
      }

      for (const cat of validatedCategories) {
        if (cat.id && existingById.has(cat.id)) {
          await client.query(
            `UPDATE "TicketCategory" SET "name" = $1, "description" = $2, "quantity" = $3,
             "sortOrder" = $4, "updatedAt" = NOW() WHERE "id" = $5 AND "eventId" = $6`,
            [cat.name, cat.description || '', cat.quantity, cat.sortOrder, cat.id, event.id]
          );
        } else {
          await client.query(
            `INSERT INTO "TicketCategory" (
              "id", "eventId", "name", "description", "quantity", "sortOrder", "updatedAt"
             ) VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, NOW())`,
            [event.id, cat.name, cat.description || '', cat.quantity, cat.sortOrder]
          );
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

    await updateEventFields(event.id, { status: nextStatus });
    const { event: updated } = await getOwnedEvent(event.id, req.org!.id);
    if (!updated) throw new Error('Updated event could not be reloaded.');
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

    await query('DELETE FROM "Event" WHERE "id" = $1', [event.id]);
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

    const registrations = await query<{ id: string; ticketCategoryId: string; createdAt: Date }>(
      `SELECT "id", "ticketCategoryId", "createdAt" FROM "Registration"
       WHERE "eventId" = $1 ORDER BY "createdAt" ASC`,
      [event.id]
    );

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

    const clauses = ['r."eventId" = $1'];
    const values: unknown[] = [event.id];
    if (ticketCategoryId) {
      values.push(ticketCategoryId);
      clauses.push(`r."ticketCategoryId" = $${values.length}`);
    }
    if (dateFrom) {
      values.push(new Date(`${dateFrom}T00:00:00.000Z`));
      clauses.push(`r."createdAt" >= $${values.length}`);
    }
    if (dateTo) {
      values.push(new Date(`${dateTo}T23:59:59.999Z`));
      clauses.push(`r."createdAt" <= $${values.length}`);
    }
    if (search) {
      values.push(`%${search}%`);
      clauses.push(
        `(r."participantName" ILIKE $${values.length} OR r."participantEmail" ILIKE $${values.length}
          OR r."participantPhone" ILIKE $${values.length} OR r."registrationCode" ILIKE $${values.length})`
      );
    }

    const rows = await query<Record<string, unknown>>(
      `SELECT r.*, json_build_object('id', t."id", 'name', t."name") AS "ticketCategory"
       FROM "Registration" r JOIN "TicketCategory" t ON t."id" = r."ticketCategoryId"
       WHERE ${clauses.join(' AND ')} ORDER BY r."createdAt" DESC`,
      values
    );

    const registrations = rows.map((r) => ({
      ...r,
      formData: parseJsonSafe<Record<string, unknown>>(String(r.formData), {}),
      uploadedFiles: parseJsonSafe<Array<{ fieldId: string; fieldLabel: string; originalName: string; url: string }>>(
        String(r.uploadedFiles),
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
    const rows = await query<Record<string, unknown>>(
      `SELECT r.*, t."name" AS ticket_category_name
       FROM "Registration" r JOIN "TicketCategory" t ON t."id" = r."ticketCategoryId"
       WHERE r."eventId" = $1 ORDER BY r."createdAt" DESC`,
      [event.id]
    );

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
      const answers = parseJsonSafe<Record<string, unknown>>(String(row.formData), {});
      const baseValues = [
        row.registrationCode,
        row.ticket_category_name,
        row.participantName,
        row.participantEmail,
        row.participantPhone,
        new Date(String(row.createdAt)).toISOString(),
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
