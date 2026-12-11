import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Flag, Share2, X } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api';
import { EventItem, PublicAvailability, RegistrationRecord } from '../types';
import { LandingPageRenderer } from '../components/LandingPageRenderer';

export function PublicEventPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [availability, setAvailability] = useState<PublicAvailability | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportEmail, setReportEmail] = useState('');
  const [reportDone, setReportDone] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiRequest<{ event: EventItem; availability: PublicAvailability }>(
      `/api/public/events/${slug}`,
      { authMode: 'none' }
    )
      .then((res) => {
        setEvent(res.event);
        setAvailability(res.availability);
        document.title = `${res.event.name} — EventCraft`;
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Event could not be loaded.');
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const handleSubmitRegistration = async ({
    ticketCategoryId,
    values,
    files,
  }: {
    ticketCategoryId: string;
    values: Record<string, string | string[]>;
    files: Record<string, File>;
  }) => {
    if (!slug) return;
    setSubmitting(true);
    setSubmitError(null);
    setFieldErrors({});

    try {
      const fd = new FormData();
      fd.append('ticketCategoryId', ticketCategoryId);
      fd.append('formData', JSON.stringify(values));
      Object.entries(files).forEach(([fieldId, file]) => {
        fd.append(`file_${fieldId}`, file);
      });

      const res = await apiRequest<{ registration: RegistrationRecord }>(
        `/api/public/events/${slug}/register`,
        {
          method: 'POST',
          body: fd,
          authMode: 'none',
        }
      );

      navigate(`/registration/${res.registration.registrationCode}`, {
        state: { registration: res.registration },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.fieldErrors) {
          const flat: Record<string, string> = {};
          Object.entries(err.fieldErrors).forEach(([k, v]) => {
            flat[k] = Array.isArray(v) ? v[0] : String(v);
          });
          setFieldErrors(flat);
        }
      } else {
        setSubmitError('Failed to submit registration.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug) return;
    await apiRequest(`/api/public/events/${slug}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason: reportReason, reporterEmail: reportEmail }),
      authMode: 'none',
    });
    setReportDone(true);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (error || !event || !availability) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Event Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{error || 'This event page does not exist.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="border-b border-slate-200 bg-white/95 px-4 py-2 text-xs text-slate-600">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <span className="truncate font-medium">
            Hosted by <strong>{event.organization?.name || event.organizerDetails}</strong>
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(window.location.href);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
            >
              <Share2 className="h-3.5 w-3.5" />
              {copied ? 'Link Copied!' : 'Share Event'}
            </button>
            <button
              type="button"
              onClick={() => {
                setReportDone(false);
                setReportOpen(true);
              }}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-600"
            >
              <Flag className="h-3.5 w-3.5" />
              Report
            </button>
          </div>
        </div>
      </div>

      <LandingPageRenderer
        event={event}
        config={event.landingPageConfig}
        formSchema={event.formSchema}
        availability={availability}
        submitting={submitting}
        submitError={submitError}
        serverFieldErrors={fieldErrors}
        onSubmitRegistration={handleSubmitRegistration}
      />

      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Report Event</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {reportDone ? (
              <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-xs font-medium text-emerald-800">
                Thank you. This report has been sent to the platform administrator for review.
              </div>
            ) : (
              <form onSubmit={handleSubmitReport} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-slate-700">Your Email (optional)</label>
                  <input
                    type="email"
                    value={reportEmail}
                    onChange={(e) => setReportEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Reason *</label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Describe why this event appears spammy or inappropriate..."
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
                >
                  Submit Report
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
