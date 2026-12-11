import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Lock,
  Search,
  Sliders,
  Ticket,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest, downloadCsvExport } from '../lib/api';
import { EventItem, FormField, LandingPageConfig, RegistrationRecord } from '../types';
import { LandingPageBuilder } from '../components/LandingPageBuilder';
import { FormBuilder } from '../components/FormBuilder';
import { TicketBuilder } from '../components/TicketBuilder';
import { RegistrationsChart } from '../components/RegistrationsChart';

type StudioTab = 'overview' | 'landing' | 'form' | 'tickets' | 'details';

interface EventDashboardStats {
  totalRegistrations: number;
  maxCapacity: number;
  seatsRemaining: number;
  categoryBreakdown: Array<{
    id: string;
    name: string;
    quantity: number;
    registered: number;
    remaining: number;
  }>;
  registrationsOverTime: Array<{ date: string; count: number }>;
}

export function EventStudioPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTab = (searchParams.get('tab') as StudioTab) || 'overview';
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [event, setEvent] = useState<EventItem | null>(null);
  const [stats, setStats] = useState<EventDashboardStats | null>(null);
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQ, setSearchQ] = useState('');
  const [filterCatId, setFilterCatId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedParticipant, setSelectedParticipant] = useState<RegistrationRecord | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Edit Details form state
  const [editSaving, setEditSaving] = useState(false);
  const [editMsg, setEditMsg] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    slug: '',
    category: '',
    description: '',
    eventDate: '',
    startTime: '',
    endTime: '',
    mode: 'OFFLINE' as 'OFFLINE' | 'ONLINE' | 'HYBRID',
    venue: '',
    organizerDetails: '',
    contactEmail: '',
    contactPhone: '',
    promoVideoUrl: '',
    registrationStart: '',
    registrationEnd: '',
  });
  const [editBanner, setEditBanner] = useState<File | null>(null);
  const [editLogo, setEditLogo] = useState<File | null>(null);

  const loadEventData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const dashRes = await apiRequest<{ event: EventItem; stats: EventDashboardStats }>(
        `/api/events/${id}/dashboard`,
        { authMode: 'org' }
      );
      setEvent(dashRes.event);
      setStats(dashRes.stats);
      setEditForm({
        name: dashRes.event.name,
        slug: dashRes.event.slug,
        category: dashRes.event.category,
        description: dashRes.event.description,
        eventDate: dashRes.event.eventDate.slice(0, 10),
        startTime: dashRes.event.startTime,
        endTime: dashRes.event.endTime,
        mode: dashRes.event.mode,
        venue: dashRes.event.venue,
        organizerDetails: dashRes.event.organizerDetails,
        contactEmail: dashRes.event.contactEmail,
        contactPhone: dashRes.event.contactPhone,
        promoVideoUrl: dashRes.event.promoVideoUrl || '',
        registrationStart: dashRes.event.registrationStart.slice(0, 16),
        registrationEnd: dashRes.event.registrationEnd.slice(0, 16),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load event.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadParticipants = useCallback(async () => {
    if (!id) return;
    const params = new URLSearchParams();
    if (searchQ.trim()) params.set('q', searchQ.trim());
    if (filterCatId) params.set('ticketCategoryId', filterCatId);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);

    const res = await apiRequest<{ registrations: RegistrationRecord[] }>(
      `/api/events/${id}/registrations?${params.toString()}`,
      { authMode: 'org' }
    );
    setRegistrations(res.registrations);
  }, [id, searchQ, filterCatId, dateFrom, dateTo]);

  useEffect(() => {
    loadEventData();
  }, [loadEventData]);

  useEffect(() => {
    loadParticipants().catch(() => {});
  }, [loadParticipants]);

  const changeTab = (tab: StudioTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleStatusChange = async (status: 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'CANCELLED') => {
    if (!event) return;
    const res = await apiRequest<{ event: EventItem }>(`/api/events/${event.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
      authMode: 'org',
    });
    setEvent(res.event);
  };

  const handleDeleteEvent = async () => {
    if (!event) return;
    if (!window.confirm(`Permanently delete "${event.name}" and all its registrations?`)) return;
    await apiRequest(`/api/events/${event.id}`, { method: 'DELETE', authMode: 'org' });
    navigate('/dashboard');
  };

  const handleCopyPublicUrl = () => {
    if (!event) return;
    const url = `${window.location.origin}/event/${event.slug}`;
    navigator.clipboard.writeText(url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setEditSaving(true);
    setEditMsg(null);
    try {
      const fd = new FormData();
      fd.append('name', editForm.name);
      fd.append('slug', editForm.slug);
      fd.append('category', editForm.category);
      fd.append('description', editForm.description);
      fd.append('eventDate', editForm.eventDate);
      fd.append('startTime', editForm.startTime);
      fd.append('endTime', editForm.endTime);
      fd.append('mode', editForm.mode);
      fd.append('venue', editForm.venue);
      fd.append('organizerDetails', editForm.organizerDetails);
      fd.append('contactEmail', editForm.contactEmail);
      fd.append('contactPhone', editForm.contactPhone);
      fd.append('maxCapacity', String(event.maxCapacity));
      fd.append('registrationStart', new Date(editForm.registrationStart).toISOString());
      fd.append('registrationEnd', new Date(editForm.registrationEnd).toISOString());
      if (editForm.promoVideoUrl) fd.append('promoVideoUrl', editForm.promoVideoUrl);
      if (editBanner) fd.append('banner', editBanner);
      if (editLogo) fd.append('logo', editLogo);

      const res = await apiRequest<{ event: EventItem }>(`/api/events/${event.id}`, {
        method: 'PUT',
        body: fd,
        authMode: 'org',
      });
      setEvent(res.event);
      setEditMsg('Event details updated!');
      setTimeout(() => setEditMsg(null), 3000);
    } finally {
      setEditSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="h-40 animate-pulse rounded-2xl bg-white border border-slate-200" />
      </div>
    );
  }

  if (error || !event || !stats) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error || 'Event not found.'}
        </div>
      </div>
    );
  }

  const publicUrl = `${window.location.origin}/event/${event.slug}`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {searchParams.get('created') === '1' && (
        <div className="mb-4 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-medium text-indigo-800">
          Event draft created! Customize your Landing Page, Registration Form, and Tickets, then click <strong>Publish Event</strong> to go live.
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/dashboard" className="text-xs font-semibold text-indigo-600 hover:underline">
                ← Dashboard
              </Link>
              <span className="text-slate-300">/</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                {event.status}
              </span>
              <span className="text-xs text-slate-500">{event.category}</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{event.name}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono text-slate-700">{publicUrl}</span>
              <button
                type="button"
                onClick={handleCopyPublicUrl}
                className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-200"
              >
                {copiedUrl ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copiedUrl ? 'Copied' : 'Copy Link'}
              </button>
              {event.status !== 'DRAFT' && (
                <Link
                  to={`/event/${event.slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                >
                  Open Public Page <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {event.status !== 'PUBLISHED' && event.status !== 'TAKEN_DOWN' && (
              <button
                type="button"
                onClick={() => handleStatusChange('PUBLISHED')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Globe className="h-4 w-4" /> Publish Event
              </button>
            )}
            {event.status === 'PUBLISHED' && (
              <>
                <button
                  type="button"
                  onClick={() => handleStatusChange('CLOSED')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <Lock className="h-4 w-4" /> Close Registrations
                </button>
                <button
                  type="button"
                  onClick={() => handleStatusChange('DRAFT')}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Unpublish
                </button>
              </>
            )}
            {event.status !== 'CANCELLED' && event.status !== 'TAKEN_DOWN' && (
              <button
                type="button"
                onClick={() => handleStatusChange('CANCELLED')}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <XCircle className="h-4 w-4" /> Cancel Event
              </button>
            )}
            <button
              type="button"
              onClick={handleDeleteEvent}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-4">
          {[
            { id: 'overview', label: 'Overview & Participants', icon: Users },
            { id: 'landing', label: 'Landing Page Builder', icon: Eye },
            { id: 'form', label: 'Registration Form', icon: FileText },
            { id: 'tickets', label: 'Ticket Categories', icon: Ticket },
            { id: 'details', label: 'Event Details & Media', icon: Sliders },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => changeTab(tab.id as StudioTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6">
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase text-slate-500">Total Registrations</p>
                <p className="mt-1 text-3xl font-extrabold text-slate-900">
                  {stats.totalRegistrations}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase text-slate-500">Seats Remaining</p>
                <p className="mt-1 text-3xl font-extrabold text-emerald-600">
                  {stats.seatsRemaining}{' '}
                  <span className="text-sm font-medium text-slate-400">/ {stats.maxCapacity}</span>
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold uppercase text-slate-500">Ticket Categories</p>
                <div className="mt-2 space-y-1">
                  {stats.categoryBreakdown.map((c) => (
                    <div key={c.id} className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{c.name}</span>
                      <span className="font-bold text-slate-900">
                        {c.registered} / {c.quantity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <RegistrationsChart data={stats.registrationsOverTime} />

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Registered Participants</h2>
                  <p className="text-xs text-slate-500">
                    Search, filter by ticket or registration date, inspect full submissions, or export CSV.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadCsvExport(event.id, event.slug)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Download className="h-4 w-4" /> Export CSV
                </button>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                <div className="relative sm:col-span-2">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder="Search by name, email, phone, or ID..."
                    className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs"
                  />
                </div>
                <select
                  value={filterCatId}
                  onChange={(e) => setFilterCatId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">All Ticket Categories</option>
                  {event.ticketCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    title="From date"
                    className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                  />
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    title="To date"
                    className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                {registrations.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                    No matching participant registrations found.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Reg ID</th>
                        <th className="px-3 py-2.5 font-semibold">Participant</th>
                        <th className="px-3 py-2.5 font-semibold">Email</th>
                        <th className="px-3 py-2.5 font-semibold">Phone</th>
                        <th className="px-3 py-2.5 font-semibold">Ticket</th>
                        <th className="px-3 py-2.5 font-semibold">Date</th>
                        <th className="px-3 py-2.5 font-semibold">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {registrations.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-mono font-semibold text-indigo-700">
                            {r.registrationCode}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {r.participantName}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">{r.participantEmail}</td>
                          <td className="px-3 py-2.5 text-slate-600">{r.participantPhone || '—'}</td>
                          <td className="px-3 py-2.5">
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                              {r.ticketCategory.name}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-slate-500">
                            {new Date(r.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedParticipant(r)}
                              className="font-semibold text-indigo-600 hover:underline"
                            >
                              View Full
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'landing' && (
          <LandingPageBuilder
            event={event}
            initialConfig={event.landingPageConfig}
            formSchema={event.formSchema}
            onSave={async (landingPageConfig: LandingPageConfig) => {
              const res = await apiRequest<{ event: EventItem }>(
                `/api/events/${event.id}/landing-page`,
                {
                  method: 'PUT',
                  body: JSON.stringify({ landingPageConfig }),
                  authMode: 'org',
                }
              );
              setEvent(res.event);
            }}
          />
        )}

        {activeTab === 'form' && (
          <FormBuilder
            initialSchema={event.formSchema}
            onSave={async (formSchema: FormField[]) => {
              const res = await apiRequest<{ event: EventItem }>(
                `/api/events/${event.id}/form-schema`,
                {
                  method: 'PUT',
                  body: JSON.stringify({ formSchema }),
                  authMode: 'org',
                }
              );
              setEvent(res.event);
            }}
          />
        )}

        {activeTab === 'tickets' && (
          <TicketBuilder
            initialCategories={event.ticketCategories}
            initialMaxCapacity={event.maxCapacity}
            onSave={async (payload) => {
              const res = await apiRequest<{ event: EventItem }>(`/api/events/${event.id}/tickets`, {
                method: 'PUT',
                body: JSON.stringify(payload),
                authMode: 'org',
              });
              setEvent(res.event);
              await loadEventData();
            }}
          />
        )}

        {activeTab === 'details' && (
          <form
            onSubmit={handleSaveDetails}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Edit Event Details &amp; Media</h2>
              {editMsg && (
                <span className="rounded-lg bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  {editMsg}
                </span>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-700">Event Name</label>
                <input
                  value={editForm.name}
                  onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Public Slug</label>
                <input
                  value={editForm.slug}
                  onChange={(e) => setEditForm((p) => ({ ...p, slug: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Event Date</label>
                <input
                  type="date"
                  value={editForm.eventDate}
                  onChange={(e) => setEditForm((p) => ({ ...p, eventDate: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Start Time</label>
                  <input
                    type="time"
                    value={editForm.startTime}
                    onChange={(e) => setEditForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">End Time</label>
                  <input
                    type="time"
                    value={editForm.endTime}
                    onChange={(e) => setEditForm((p) => ({ ...p, endTime: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Format</label>
                <select
                  value={editForm.mode}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      mode: e.target.value as 'OFFLINE' | 'ONLINE' | 'HYBRID',
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="OFFLINE">Offline</option>
                  <option value="ONLINE">Online</option>
                  <option value="HYBRID">Hybrid</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Venue / Link</label>
                <input
                  value={editForm.venue}
                  onChange={(e) => setEditForm((p) => ({ ...p, venue: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Registration Opens</label>
                <input
                  type="datetime-local"
                  value={editForm.registrationStart}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, registrationStart: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Registration Closes</label>
                <input
                  type="datetime-local"
                  value={editForm.registrationEnd}
                  onChange={(e) => setEditForm((p) => ({ ...p, registrationEnd: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-700">Promotional Video URL</label>
                <input
                  value={editForm.promoVideoUrl}
                  onChange={(e) => setEditForm((p) => ({ ...p, promoVideoUrl: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Replace Banner Image</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setEditBanner(e.target.files?.[0] || null)}
                  className="mt-1 block w-full text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Replace Event Logo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setEditLogo(e.target.files?.[0] || null)}
                  className="mt-1 block w-full text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={editSaving}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </div>

      {selectedParticipant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-indigo-600">
                  {selectedParticipant.registrationCode}
                </span>
                <h3 className="text-lg font-bold text-slate-900">
                  {selectedParticipant.participantName}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedParticipant.ticketCategory.name} •{' '}
                  {new Date(selectedParticipant.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedParticipant(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 text-xs">
              {event.formSchema.map((field) => {
                const val = selectedParticipant.formData[field.id];
                const displayVal = Array.isArray(val) ? val.join(', ') : String(val ?? '—');
                return (
                  <div key={field.id} className="py-2.5">
                    <p className="font-semibold text-slate-500">{field.label}</p>
                    {field.type === 'file' && displayVal.startsWith('/uploads/') ? (
                      <a
                        href={displayVal}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 font-semibold text-indigo-600 underline"
                      >
                        Download Uploaded File <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <p className="mt-0.5 font-medium text-slate-900">{displayVal || '—'}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
