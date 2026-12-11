import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { generateQrDataUrl } from './qr.service.js';

let cachedTransporter: nodemailer.Transporter | null = null;
let usingEthereal = false;

async function getTransporter(): Promise<nodemailer.Transporter | null> {
  if (cachedTransporter) return cachedTransporter;

  if (env.smtpHost && env.smtpUser && env.smtpPass) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
    usingEthereal = false;
    return cachedTransporter;
  }

  if (process.env.NODE_ENV === 'test' || process.env.VITEST) {
    return null;
  }

  try {
    const testAccount = await Promise.race([
      nodemailer.createTestAccount(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Ethereal timeout')), 3000)
      ),
    ]);
    cachedTransporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    usingEthereal = true;
    return cachedTransporter;
  } catch {
    // Offline/timeout fallback: skip SMTP transport cleanly without failing registration
    return null;
  }
}

export interface SendConfirmationEmailInput {
  to: string;
  participantName: string;
  registrationCode: string;
  eventName: string;
  eventDate: Date;
  startTime: string;
  endTime: string;
  venue: string;
  mode: string;
  ticketCategoryName: string;
  organizationName: string;
  qrPayload: string;
}

export async function sendRegistrationConfirmationEmail(
  input: SendConfirmationEmailInput
): Promise<{ status: 'SENT' | 'PREVIEW' | 'FAILED'; previewUrl?: string }> {
  if (!input.to) {
    return { status: 'FAILED' };
  }

  try {
    const qrDataUrl = await generateQrDataUrl(input.qrPayload);
    const transporter = await getTransporter();

    if (!transporter) {
      console.log(
        `[Email Fallback] Confirmation for ${input.to} | Code: ${input.registrationCode} | Event: ${input.eventName}`
      );
      return { status: 'PREVIEW' };
    }

    const formattedDate = input.eventDate.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: #4f46e5; color: #ffffff; padding: 24px;">
          <h1 style="margin: 0; font-size: 22px;">Registration Confirmed!</h1>
          <p style="margin: 6px 0 0; opacity: 0.9;">${input.eventName}</p>
        </div>
        <div style="padding: 24px; color: #0f172a;">
          <p>Hi <strong>${input.participantName}</strong>,</p>
          <p>Your free registration with <strong>${input.organizationName}</strong> is confirmed. Keep this ticket code handy for entry.</p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
            <p style="margin: 4px 0;"><strong>Registration ID:</strong> ${input.registrationCode}</p>
            <p style="margin: 4px 0;"><strong>Ticket Category:</strong> ${input.ticketCategoryName} (Free)</p>
            <p style="margin: 4px 0;"><strong>Date:</strong> ${formattedDate}</p>
            <p style="margin: 4px 0;"><strong>Time:</strong> ${input.startTime} - ${input.endTime}</p>
            <p style="margin: 4px 0;"><strong>Location (${input.mode}):</strong> ${input.venue}</p>
          </div>
          <div style="text-align: center; margin-top: 20px;">
            <p style="font-size: 13px; color: #475569; margin-bottom: 8px;">Entry QR Pass</p>
            <img src="${qrDataUrl}" alt="Ticket QR Code" style="width: 180px; height: 180px; border: 1px solid #e2e8f0; border-radius: 8px;" />
          </div>
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: env.smtpFrom,
      to: input.to,
      subject: `Your Ticket for ${input.eventName} (${input.registrationCode})`,
      html,
    });

    const previewUrl = usingEthereal ? nodemailer.getTestMessageUrl(info) || undefined : undefined;
    return {
      status: usingEthereal ? 'PREVIEW' : 'SENT',
      previewUrl,
    };
  } catch (err) {
    console.warn('[Email] Failed to send confirmation email:', err);
    return { status: 'FAILED' };
  }
}
