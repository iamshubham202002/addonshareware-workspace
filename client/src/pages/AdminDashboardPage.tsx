import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Building2, Calendar, LogOut, ShieldCheck, Users } from 'lucide-react';
import { apiRequest, setAdminToken } from '../lib/api';

interface AdminOverview {
  totalOrganizations: number;
  activeOrganizations: number;
  totalEvents: number;
  publishedEvents: number;
  totalRegistrations: number;
  openReports: number;
}

interface AdminOrg {
  id: string;
  name: string;
  email: string;
  phone: string;
  isActive: boolean;
  createdAt: string;
  _count: { events: number };
}

interface AdminEvent {
  id: string;
  slug: string;
  name: string;
  category: string;
  status: string;
  takenDownReason: string | null;
  maxCapacity: number;
  organization: { id: string; name: string; email: string; isActive: boolean };
  _count: { registrations: number; reports: number };
}

interface AdminReport {
  id: string;
  reason: string;
  reporterEmail: string | null;
  status: string;
  createdAt: string;
  event: {
    id: string;
    name: string;
    slug: string;
    status: string;
    organization: { name: string };
  };
}

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [orgs, setOrgs] = useState<AdminOrg[]>([]);
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [tab, setTab] = useState<'orgs' | 'events' | 'reports'>('orgs');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [ov, oRes, eRes, rRes] = await Promise.all([
        apiRequest<{ stats: AdminOverview }>('/api/admin/overview', { authMode: 'admin' }),
        apiRequest<{ organizations: AdminOrg[] }>('/api/admin/organizations', { authMode: 'admin' }),
        apiRequest<{ events: AdminEvent[] }>('/api/admin/events', { authMode: 'admin' }),
        apiRequest<{ reports: AdminReport[] }>('/api/admin/reports', { authMode: 'admin' }),
      ]);
      setOverview(ov.stats);
      setOrgs(oRes.organizations);
      setEvents(eRes.events);
      setReports(rRes.reports);
    } catch {
      setAdminToken(null);
      navigate('/admin/login');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleOrgActive = async (org: AdminOrg) => {
    await apiRequest(`/api/admin/organizations/${org.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !org.isActive }),
      authMode: 'admin',
    });
    await loadAll();
  };

  const toggleEventTakedown = async (ev: AdminEvent) => {
    const takingDown = ev.status !== 'TAKEN_DOWN';
    const reason = takingDown
      ? window.prompt('Reason for taking down this event:', 'Violates platform guidelines') ||
        'Policy violation'
      : '';
    if (takingDown && !reason) return;

    await apiRequest(`/api/admin/events/${ev.id}/takedown`, {
      method: 'PATCH',
      body: JSON.stringify({ takeDown: takingDown, reason }),
      authMode: 'admin',
    });
    await loadAll();
  };

  const handleAdminLogout = async () => {
    await apiRequest('/api/admin/logout', { method: 'POST', authMode: 'admin' }).catch(() => {});
    setAdminToken(null);
    navigate('/admin/login');
  };

  if (loading || !overview) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-indigo-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Platform Admin Dashboard</h1>
            <p className="text-xs text-slate-500">
              Manage all organizations, events, and reported content across EventCraft.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAdminLogout}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-4 w-4" /> Admin Logout
        </button>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Organizations</span>
            <Building2 className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {overview.activeOrganizations}{' '}
            <span className="text-xs font-medium text-slate-400">
              / {overview.totalOrganizations} active
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Events</span>
            <Calendar className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {overview.totalEvents}{' '}
            <span className="text-xs font-medium text-slate-400">
              ({overview.publishedEvents} live)
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Platform Registrations</span>
            <Users className="h-4 w-4 text-cyan-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {overview.totalRegistrations}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Open Event Reports</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-rose-600">{overview.openReports}</p>
        </div>
      </div>

      <div className="mt-6 flex gap-2">
        {[
          { id: 'orgs', label: `Organizations (${orgs.length})` },
          { id: 'events', label: `All Events (${events.length})` },
          { id: 'reports', label: `Reports (${reports.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as 'orgs' | 'events' | 'reports')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              tab === item.id
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        {tab === 'orgs' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Organization</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">Events</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orgs.map((org) => (
                <tr key={org.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{org.name}</td>
                  <td className="px-4 py-3 text-slate-600">{org.email}</td>
                  <td className="px-4 py-3 text-slate-600">{org.phone}</td>
                  <td className="px-4 py-3">{org._count.events}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-bold ${
                        org.isActive
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {org.isActive ? 'ACTIVE' : 'DEACTIVATED'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleOrgActive(org)}
                      className={`rounded-lg px-3 py-1 font-semibold ${
                        org.isActive
                          ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      {org.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'events' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Event</th>
                <th className="px-4 py-3 font-semibold">Organization</th>
                <th className="px-4 py-3 font-semibold">Registrations</th>
                <th className="px-4 py-3 font-semibold">Reports</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{ev.name}</p>
                    <p className="font-mono text-[11px] text-slate-400">/event/{ev.slug}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{ev.organization.name}</td>
                  <td className="px-4 py-3">
                    {ev._count.registrations} / {ev.maxCapacity}
                  </td>
                  <td className="px-4 py-3">{ev._count.reports}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-bold ${
                        ev.status === 'TAKEN_DOWN'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {ev.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleEventTakedown(ev)}
                      className={`rounded-lg px-3 py-1 font-semibold ${
                        ev.status === 'TAKEN_DOWN'
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                      }`}
                    >
                      {ev.status === 'TAKEN_DOWN' ? 'Restore Event' : 'Take Down'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'reports' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Event</th>
                <th className="px-4 py-3 font-semibold">Reason</th>
                <th className="px-4 py-3 font-semibold">Reporter</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No event reports submitted.
                  </td>
                </tr>
              ) : (
                reports.map((rep) => (
                  <tr key={rep.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {rep.event.name}
                      <span className="block text-[11px] font-normal text-slate-500">
                        {rep.event.organization.name} ({rep.event.status})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{rep.reason}</td>
                    <td className="px-4 py-3 text-slate-500">{rep.reporterEmail || 'Anonymous'}</td>
                    <td className="px-4 py-3 font-bold">{rep.status}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        {rep.event.status !== 'TAKEN_DOWN' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/events/${rep.event.id}/takedown`, {
                                method: 'PATCH',
                                body: JSON.stringify({ takeDown: true, reason: rep.reason }),
                                authMode: 'admin',
                              });
                              await loadAll();
                            }}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
                          >
                            Take Down Event
                          </button>
                        )}
                        {rep.status === 'OPEN' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/reports/${rep.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'DISMISSED' }),
                                authMode: 'admin',
                              });
                              await loadAll();
                            }}
                            className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold text-slate-600"
                          >
                            Dismiss
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
