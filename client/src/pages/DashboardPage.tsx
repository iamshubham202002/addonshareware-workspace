import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  ExternalLink,
  Layers,
  PlusCircle,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { EventStatus } from '../types';

interface DashboardEvent {
  id: string;
  slug: string;
  name: string;
  category: string;
  eventDate: string;
  startTime: string;
  venue: string;
  mode: string;
  status: EventStatus;
  maxCapacity: number;
  _count: { registrations: number };
}

interface DashboardRegistration {
  id: string;
  registrationCode: string;
  participantName: string;
  participantEmail: string;
  createdAt: string;
  event: { id: string; name: string; slug: string };
  ticketCategory: { id: string; name: string };
}

interface DashboardResponse {
  stats: {
    totalEvents: number;
    totalActiveEvents: number;
    totalRegistrations: number;
  };
  upcomingEvents: DashboardEvent[];
  pastEvents: DashboardEvent[];
  recentRegistrations: DashboardRegistration[];
}

const STATUS_STYLES: Record<EventStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  PUBLISHED: 'bg-emerald-100 text-emerald-700',
  CLOSED: 'bg-amber-100 text-amber-800',
  CANCELLED: 'bg-rose-100 text-rose-700',
  TAKEN_DOWN: 'bg-rose-200 text-rose-900',
};

export function DashboardPage() {
  const { org } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<DashboardResponse>('/api/org/dashboard', { authMode: 'org' })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error || 'Unable to load organization dashboard.'}
        </div>
      </div>
    );
  }

  const renderEventList = (items: DashboardEvent[], emptyLabel: string) => {
    if (items.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          {emptyLabel}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {items.map((ev) => (
          <div
            key={ev.id}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLES[ev.status]}`}>
                  {ev.status}
                </span>
                <span className="text-xs font-medium text-slate-500">{ev.category}</span>
              </div>
              <h3 className="mt-1 truncate text-base font-bold text-slate-900">{ev.name}</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {new Date(ev.eventDate).toLocaleDateString()} • {ev.startTime} • {ev.venue} •{' '}
                <strong className="text-slate-700">
                  {ev._count.registrations} / {ev.maxCapacity}
                </strong>{' '}
                registered
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {ev.status === 'PUBLISHED' && (
                <Link
                  to={`/event/${ev.slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Public Page <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              )}
              <Link
                to={`/events/${ev.id}/manage`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Settings className="h-3.5 w-3.5" />
                Manage &amp; Build
              </Link>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            {org?.name} Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track events, build landing pages, and manage attendee registrations.
          </p>
        </div>

        <Link
          to="/events/new"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <PlusCircle className="h-4 w-4" />
          Create New Event
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Events Created
            </span>
            <Layers className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">{data.stats.totalEvents}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Active (Published)
            </span>
            <Sparkles className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {data.stats.totalActiveEvents}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Registrations
            </span>
            <Users className="h-5 w-5 text-cyan-600" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {data.stats.totalRegistrations}
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
              <Calendar className="h-5 w-5 text-indigo-600" /> Upcoming &amp; Active Events
            </h2>
            {renderEventList(
              data.upcomingEvents,
              'No upcoming events yet. Click "Create New Event" to get started.'
            )}
          </div>

          <div>
            <h2 className="mb-3 text-lg font-bold text-slate-900">Past &amp; Cancelled Events</h2>
            {renderEventList(data.pastEvents, 'No past or cancelled events.')}
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Recent Registrations</h2>
            <p className="text-xs text-slate-500">Latest participants across your events</p>

            {data.recentRegistrations.length === 0 ? (
              <p className="mt-6 text-center text-xs text-slate-500">
                No registrations collected yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {data.recentRegistrations.map((reg) => (
                  <div key={reg.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {reg.participantName}
                      </p>
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                        {reg.ticketCategory.name}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500">{reg.participantEmail}</p>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                      <Link
                        to={`/events/${reg.event.id}/manage`}
                        className="truncate font-medium text-indigo-600 hover:underline"
                      >
                        {reg.event.name}
                      </Link>
                      <span>{new Date(reg.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
