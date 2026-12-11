import { z } from 'zod';
import { FormField } from '../types/event.js';

export const phoneRegex = /^[+]?[\d\s().-]{7,20}$/;
export const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const orgRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Organization name must be at least 2 characters').max(120),
  email: z.string().trim().email('Please provide a valid email address').toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, 'Please provide a valid phone number (7-20 digits/characters)'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(100, 'Password is too long'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(1500),
});

export const orgLoginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const eventInputSchema = z.object({
  name: z.string().trim().min(3, 'Event name must be at least 3 characters').max(160),
  slug: z.string().trim().optional(),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(5000),
  category: z.string().trim().min(2, 'Category is required').max(60),
  eventDate: z.string().min(1, 'Event date is required'),
  startTime: z.string().min(1, 'Start time is required'),
  endTime: z.string().min(1, 'End time is required'),
  mode: z.enum(['OFFLINE', 'ONLINE', 'HYBRID']).default('OFFLINE'),
  venue: z.string().trim().min(2, 'Venue or online link is required').max(300),
  organizerDetails: z.string().trim().min(2, 'Organizer details are required').max(500),
  contactEmail: z.string().trim().email('Valid contact email is required'),
  contactPhone: z.string().trim().regex(phoneRegex, 'Valid contact phone is required'),
  promoVideoUrl: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || /^https?:\/\/.+/i.test(val),
      'Promotional video URL must start with http:// or https://'
    ),
  maxCapacity: z.coerce.number().int().min(1, 'Max capacity must be at least 1').max(100000),
  registrationStart: z.string().min(1, 'Registration start date is required'),
  registrationEnd: z.string().min(1, 'Registration end date is required'),
});

export const ticketCategoryInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Ticket category name is required').max(80),
  description: z.string().trim().max(300).optional().default(''),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(100000),
});

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  normalizedData: Record<string, string | string[] | number | boolean>;
  participantName: string;
  participantEmail: string;
  participantPhone: string;
}

export function validateDynamicSubmission(
  schema: FormField[],
  rawValues: Record<string, unknown>,
  uploadedFilesByFieldId: Record<string, { originalName: string; url: string }>
): ValidationResult {
  const errors: Record<string, string> = {};
  const normalizedData: Record<string, string | string[] | number | boolean> = {};

  let participantName = '';
  let participantEmail = '';
  let participantPhone = '';

  for (const field of schema) {
    const raw = rawValues[field.id];

    if (field.type === 'file') {
      const uploaded = uploadedFilesByFieldId[field.id];
      if (field.required && !uploaded) {
        errors[field.id] = `${field.label} is required`;
      } else if (uploaded) {
        normalizedData[field.id] = uploaded.url;
      }
      continue;
    }

    if (field.type === 'checkbox') {
      const selected: string[] = Array.isArray(raw)
        ? raw.map((v) => String(v).trim()).filter(Boolean)
        : typeof raw === 'string' && raw.trim()
          ? raw
              .split(',')
              .map((v) => v.trim())
              .filter(Boolean)
          : [];

      if (field.required && selected.length === 0) {
        errors[field.id] = `Please select at least one option for ${field.label}`;
      } else if (field.options && field.options.length > 0) {
        const invalid = selected.filter((item) => !field.options!.includes(item));
        if (invalid.length > 0) {
          errors[field.id] = `Invalid option selected for ${field.label}`;
        }
      }
      normalizedData[field.id] = selected;
      continue;
    }

    const strVal = raw === undefined || raw === null ? '' : String(raw).trim();

    if (field.required && !strVal) {
      errors[field.id] = `${field.label} is required`;
      continue;
    }

    if (!strVal) {
      normalizedData[field.id] = '';
      continue;
    }

    if (field.type === 'email') {
      if (!emailRegex.test(strVal)) {
        errors[field.id] = `Enter a valid email address for ${field.label}`;
      }
      if (!participantEmail) participantEmail = strVal.toLowerCase();
    }

    if (field.type === 'phone') {
      if (!phoneRegex.test(strVal)) {
        errors[field.id] = `Enter a valid phone number for ${field.label}`;
      }
      if (!participantPhone) participantPhone = strVal;
    }

    if (field.type === 'number') {
      const num = Number(strVal);
      if (Number.isNaN(num)) {
        errors[field.id] = `${field.label} must be a valid number`;
      } else {
        if (field.validation?.min !== undefined && num < field.validation.min) {
          errors[field.id] = `${field.label} must be at least ${field.validation.min}`;
        }
        if (field.validation?.max !== undefined && num > field.validation.max) {
          errors[field.id] = `${field.label} must be at most ${field.validation.max}`;
        }
        normalizedData[field.id] = num;
        continue;
      }
    }

    if (
      (field.type === 'short_text' || field.type === 'long_text') &&
      field.validation
    ) {
      if (
        field.validation.minLength !== undefined &&
        strVal.length < field.validation.minLength
      ) {
        errors[field.id] = `${field.label} must be at least ${field.validation.minLength} characters`;
      }
      if (
        field.validation.maxLength !== undefined &&
        strVal.length > field.validation.maxLength
      ) {
        errors[field.id] = `${field.label} must be at most ${field.validation.maxLength} characters`;
      }
    }

    if ((field.type === 'dropdown' || field.type === 'radio') && field.options?.length) {
      if (!field.options.includes(strVal)) {
        errors[field.id] = `Please select a valid option for ${field.label}`;
      }
    }

    if (field.type === 'date') {
      const parsed = Date.parse(strVal);
      if (Number.isNaN(parsed)) {
        errors[field.id] = `Enter a valid date for ${field.label}`;
      }
    }

    // Heuristic extraction of name/email/phone for dashboard indexing
    const lowerLabel = field.label.toLowerCase();
    if (!participantName && (lowerLabel.includes('name') || field.id === 'full_name')) {
      participantName = strVal;
    }
    if (!participantEmail && lowerLabel.includes('email')) {
      participantEmail = strVal.toLowerCase();
    }
    if (!participantPhone && (lowerLabel.includes('phone') || lowerLabel.includes('mobile'))) {
      participantPhone = strVal;
    }

    normalizedData[field.id] = strVal;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalizedData,
    participantName: participantName || 'Participant',
    participantEmail: participantEmail || '',
    participantPhone: participantPhone || '',
  };
}
