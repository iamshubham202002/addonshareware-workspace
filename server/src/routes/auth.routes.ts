import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { requireOrg, signToken } from '../middleware/auth.js';
import { uploadImage } from '../middleware/upload.js';
import { orgLoginSchema, orgRegisterSchema } from '../utils/validation.js';

const router = Router();

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

router.post('/register', uploadImage.single('logo'), async (req: Request, res: Response) => {
  try {
    const parsed = orgRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.errors[0]?.message || 'Invalid registration data',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { name, email, phone, password, description } = parsed.data;
    const existing = await prisma.organization.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({ error: 'An organization with this email already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const logoUrl = req.file ? `/uploads/${req.file.filename}` : null;

    const org = await prisma.organization.create({
      data: {
        name,
        email,
        phone,
        passwordHash,
        description,
        logoUrl,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        logoUrl: true,
        description: true,
        isActive: true,
        createdAt: true,
      },
    });

    const token = signToken({ sub: org.id, role: 'ORG', email: org.email });
    res.cookie('org_token', token, COOKIE_OPTIONS);
    res.status(201).json({ token, organization: org });
  } catch (err) {
    console.error('Org register error:', err);
    res.status(500).json({ error: 'Failed to register organization.' });
  }
});

router.post('/login', async (req: Request, res: Response) => {
  try {
    const parsed = orgLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid credentials' });
      return;
    }

    const { email, password } = parsed.data;
    const org = await prisma.organization.findUnique({ where: { email } });

    if (!org) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const passwordValid = await bcrypt.compare(password, org.passwordHash);
    if (!passwordValid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!org.isActive) {
      res.status(403).json({
        error: 'Your organization account has been deactivated. Contact the platform administrator.',
      });
      return;
    }

    const token = signToken({ sub: org.id, role: 'ORG', email: org.email });
    res.cookie('org_token', token, COOKIE_OPTIONS);
    res.json({
      token,
      organization: {
        id: org.id,
        name: org.name,
        email: org.email,
        phone: org.phone,
        logoUrl: org.logoUrl,
        description: org.description,
        isActive: org.isActive,
        createdAt: org.createdAt,
      },
    });
  } catch (err) {
    console.error('Org login error:', err);
    res.status(500).json({ error: 'Failed to sign in.' });
  }
});

router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('org_token');
  res.json({ message: 'Logged out successfully.' });
});

router.get('/me', requireOrg, async (req: Request, res: Response) => {
  const org = await prisma.organization.findUnique({
    where: { id: req.org!.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      logoUrl: true,
      description: true,
      isActive: true,
      createdAt: true,
    },
  });
  res.json({ organization: org });
});

router.put(
  '/profile',
  requireOrg,
  uploadImage.single('logo'),
  async (req: Request, res: Response) => {
    try {
      const { name, phone, description } = req.body as {
        name?: string;
        phone?: string;
        description?: string;
      };
      const updates: Record<string, string> = {};
      if (name && name.trim().length >= 2) updates.name = name.trim();
      if (phone && phone.trim().length >= 7) updates.phone = phone.trim();
      if (description && description.trim().length >= 10) updates.description = description.trim();
      if (req.file) updates.logoUrl = `/uploads/${req.file.filename}`;

      const updated = await prisma.organization.update({
        where: { id: req.org!.id },
        data: updates,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          logoUrl: true,
          description: true,
          isActive: true,
          createdAt: true,
        },
      });
      res.json({ organization: updated });
    } catch (err) {
      console.error('Org profile update error:', err);
      res.status(500).json({ error: 'Failed to update organization profile.' });
    }
  }
);

export default router;
