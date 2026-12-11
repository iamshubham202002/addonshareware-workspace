import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import { Calendar, CheckCircle2, Download, ExternalLink, MapPin, Printer } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { RegistrationRecord } from '../types';

export function RegistrationConfirmationPage() {
  const { code } = useParams<{ code: string }>();
  const location = useLocation();
  const stateReg = (location.state as { registration?: RegistrationRecord } | null)?.registration;

  const [registration, setRegistration] = useState<RegistrationRecord | null>(stateReg || null);
  const [loading, setLoading] = useState(!stateReg);
  const [error, setError] = useState<string | null>(null);
  const qrWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (registration || !code) return;
    apiRequest<{ registration: RegistrationRecord }>(`/api/public/registrations/${code}`, {
      authMode: 'none',
    })
      .then((res) => setRegistration(res.registration))
      .catch((err) => setError(err instanceof Error ? err.message : 'Ticket not found.'))
      .finally(() => setLoading(false));
  }, [code, registration]);

  const handleDownloadTicketPng = () => {
    if (!registration) return;
    const qrCanvas = qrWrapperRef.current?.querySelector('canvas');
    if (!qrCanvas) return;

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background card
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header band
    ctx.fillStyle = '#4f46e5';
    ctx.fillRect(0, 0, canvas.width, 96);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(registration.event?.name || 'Event Entry Pass', 32, 48);
    ctx.font = '15px sans-serif';
    ctx.fillText(`Hosted by ${registration.event?.organization?.name || 'EventCraft'}`, 32, 76);

    // Details
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(registration.participantName, 32, 152);

    ctx.fillStyle = '#475569';
    ctx.font = '16px sans-serif';
    ctx.fillText(`Registration ID: ${registration.registrationCode}`, 32, 192);
    ctx.fillText(`Ticket Category: ${registration.ticketCategory.name} (Free)`, 32, 224);
    if (registration.event?.eventDate) {
      ctx.fillText(
        `Date: ${new Date(registration.event.eventDate).toLocaleDateString()} • ${registration.event.startTime || ''}`,
        32,
        256
      );
    }
    if (registration.event?.venue) {
      ctx.fillText(`Venue: ${registration.event.venue}`, 32, 288);
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '13px sans-serif';
    ctx.fillText('Present this QR pass at the event check-in desk.', 32, 372);

    // Draw QR code on the right
    ctx.drawImage(qrCanvas, 470, 130, 210, 210);

    const link = document.createElement('a');
    link.download = `${registration.registrationCode}-ticket.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (error || !registration) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error || 'Registration ticket not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="mb-6 text-center no-print">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-3xl font-extrabold text-slate-900">Registration Confirmed!</h1>
        <p className="mt-1 text-sm text-slate-600">
          Your free seat is reserved. A confirmation email has been processed for{' '}
          <strong>{registration.participantEmail || 'your account'}</strong>.
        </p>
        {registration.emailPreviewUrl && (
          <a
            href={registration.emailPreviewUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            View Sandbox Email Preview <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      <div className="print-only-card overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
        <div className="bg-gradient-to-r from-indigo-600 to-cyan-600 px-6 py-6 text-white sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              Official Entry Pass
            </span>
            <span className="font-mono text-sm font-bold">{registration.registrationCode}</span>
          </div>
          <h2 className="mt-3 text-2xl font-extrabold">{registration.event?.name}</h2>
          <p className="text-xs text-white/85">
            Organized by {registration.event?.organization?.name}
          </p>
        </div>

        <div className="grid gap-6 p-6 sm:grid-cols-12 sm:items-center sm:p-8">
          <div className="space-y-3 sm:col-span-7">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Attendee
              </p>
              <p className="text-lg font-bold text-slate-900">{registration.participantName}</p>
              <p className="text-xs text-slate-500">{registration.participantEmail}</p>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <div className="rounded-xl bg-indigo-50 px-3 py-2">
                <p className="text-[10px] font-bold uppercase text-indigo-500">Ticket Type</p>
                <p className="text-sm font-bold text-indigo-900">
                  {registration.ticketCategory.name} (Free)
                </p>
              </div>
              <div className="rounded-xl bg-slate-100 px-3 py-2">
                <p className="text-[10px] font-bold uppercase text-slate-500">Registration ID</p>
                <p className="font-mono text-sm font-bold text-slate-900">
                  {registration.registrationCode}
                </p>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 text-xs text-slate-600">
              {registration.event?.eventDate && (
                <p className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-indigo-600" />
                  {new Date(registration.event.eventDate).toLocaleDateString()} •{' '}
                  {registration.event.startTime} – {registration.event.endTime}
                </p>
              )}
              {registration.event?.venue && (
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-indigo-600" />
                  {registration.event.venue} ({registration.event.mode})
                </p>
              )}
            </div>
          </div>

          <div
            ref={qrWrapperRef}
            className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 sm:col-span-5"
          >
            <QRCodeCanvas value={registration.qrPayload} size={168} includeMargin />
            <p className="mt-2 text-center font-mono text-[11px] font-semibold text-slate-600">
              {registration.registrationCode}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3 no-print">
        <button
          type="button"
          onClick={handleDownloadTicketPng}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <Download className="h-4 w-4" />
          Download QR Ticket (PNG)
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-4 w-4" />
          Print / Save PDF
        </button>
        {registration.event?.slug && (
          <Link
            to={`/event/${registration.event.slug}`}
            className="rounded-xl px-4 py-2.5 text-sm font-semibold text-indigo-600 hover:underline"
          >
            Back to Event Page
          </Link>
        )}
      </div>
    </div>
  );
}
