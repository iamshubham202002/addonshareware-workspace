import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Layout,
  MapPin,
  QrCode,
  Sliders,
  Sparkles,
  Ticket,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

interface PublicEventSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  mode: string;
  venue: string;
  bannerUrl: string | null;
  maxCapacity: number;
  remainingCapacity: number;
  organization: {
    id: string;
    name: string;
    logoUrl: string | null;
  };
}

export function HomePage() {
  const [events, setEvents] = useState<PublicEventSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ events: PublicEventSummary[] }>('/api/public/events', { authMode: 'none' })
      .then((res) => setEvents(res.events))
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-bold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                No-Code Event Pages &amp; Free Registrations
              </span>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                Build your event landing page, form &amp; free ticketing in minutes.
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Organizations sign up, craft custom event pages with drag-and-drop sections, build dynamic registration forms, manage ticket capacities, and track attendees with QR passes &amp; CSV exports.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
                >
                  Get Started Free
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/event/techfest-2027"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  View Demo Event Page
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5 lg:col-span-5">
              {[
                { icon: Layout, title: '3 Landing Templates', desc: 'Drag & drop sections, colors, fonts & live preview.' },
                { icon: Sliders, title: 'Dynamic Forms', desc: '10 field types including file uploads & validation.' },
                { icon: Ticket, title: 'Smart Capacity', desc: 'Multiple free passes with automatic seat cutoffs.' },
                { icon: QrCode, title: 'QR Ticket & CSV', desc: 'Instant QR e-passes, email alerts & CSV export.' },
              ].map((feat) => (
                <div key={feat.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <feat.icon className="h-6 w-6 text-indigo-600" />
                  <h3 className="mt-3 text-sm font-bold text-slate-900">{feat.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Published Public Events</h2>
            <p className="text-sm text-slate-500">
              Open any event below without logging in and test participant registration.
            </p>
          </div>
          <Link
            to="/login"
            className="text-sm font-semibold text-indigo-600 hover:underline"
          >
            Organizer Sign In →
          </Link>
        </div>

        {loading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">No published events yet</h3>
            <p className="mt-1 text-sm text-slate-500">
              Register an organization and publish your first event to see it listed here.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => (
              <Link
                key={ev.id}
                to={`/event/${ev.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="h-40 w-full overflow-hidden bg-gradient-to-br from-indigo-600 to-cyan-500">
                  {ev.bannerUrl ? (
                    <img
                      src={ev.bannerUrl}
                      alt={ev.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full flex-col justify-between p-5 text-white">
                      <span className="w-fit rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
                        {ev.category}
                      </span>
                      <p className="text-lg font-bold leading-snug line-clamp-2">{ev.name}</p>
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-indigo-600">{ev.organization.name}</span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                      {ev.remainingCapacity} seats left
                    </span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-slate-900 group-hover:text-indigo-600">
                    {ev.name}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {ev.description}
                  </p>
                  <div className="mt-auto space-y-1 pt-4 text-xs text-slate-500">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {new Date(ev.eventDate).toLocaleDateString()} • {ev.startTime}
                    </p>
                    <p className="flex items-center gap-1.5 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      {ev.venue} ({ev.mode})
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
