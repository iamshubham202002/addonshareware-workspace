import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ImagePlus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { EventItem } from '../types';

const CATEGORIES = [
  'Conference',
  'Workshop',
  'Hackathon',
  'Tech Meetup',
  'Webinar',
  'Cultural',
  'Sports',
  'Community',
  'Other',
];

export function CreateEventPage() {
  const { org } = useAuth();
  const navigate = useNavigate();

  const todayStr = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date();
  nextMonth.setDate(nextMonth.getDate() + 14);
  const nextMonthStr = nextMonth.toISOString().slice(0, 10);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('Conference');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState(nextMonthStr);
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('17:00');
  const [mode, setMode] = useState<'OFFLINE' | 'ONLINE' | 'HYBRID'>('OFFLINE');
  const [venue, setVenue] = useState('');
  const [organizerDetails, setOrganizerDetails] = useState(org?.name || '');
  const [contactEmail, setContactEmail] = useState(org?.email || '');
  const [contactPhone, setContactPhone] = useState(org?.phone || '');
  const [maxCapacity, setMaxCapacity] = useState(150);
  const [registrationStart, setRegistrationStart] = useState(`${todayStr}T00:00`);
  const [registrationEnd, setRegistrationEnd] = useState(`${nextMonthStr}T09:00`);
  const [promoVideoUrl, setPromoVideoUrl] = useState('');

  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('name', name.trim());
      if (slug.trim()) fd.append('slug', slug.trim());
      fd.append('category', category);
      fd.append('description', description.trim());
      fd.append('eventDate', eventDate);
      fd.append('startTime', startTime);
      fd.append('endTime', endTime);
      fd.append('mode', mode);
      fd.append('venue', venue.trim());
      fd.append('organizerDetails', organizerDetails.trim());
      fd.append('contactEmail', contactEmail.trim());
      fd.append('contactPhone', contactPhone.trim());
      fd.append('maxCapacity', String(maxCapacity));
      fd.append('registrationStart', new Date(registrationStart).toISOString());
      fd.append('registrationEnd', new Date(registrationEnd).toISOString());
      if (promoVideoUrl.trim()) fd.append('promoVideoUrl', promoVideoUrl.trim());
      if (bannerFile) fd.append('banner', bannerFile);
      if (logoFile) fd.append('logo', logoFile);
      galleryFiles.forEach((f) => fd.append('gallery', f));

      const res = await apiRequest<{ event: EventItem }>('/api/events', {
        method: 'POST',
        body: fd,
        authMode: 'org',
      });

      navigate(`/events/${res.event.id}/manage?tab=landing&created=1`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create event.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-700">
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-3 py-1">
            <CheckCircle2 className="h-3.5 w-3.5" /> Step 1: Event Details &amp; Media
          </span>
          <span className="text-slate-400">→</span>
          <span className="text-slate-500">Step 2: Landing Page Builder</span>
          <span className="text-slate-400">→</span>
          <span className="text-slate-500">Step 3: Form &amp; Tickets</span>
          <span className="text-slate-400">→</span>
          <span className="text-slate-500">Step 4: Publish</span>
        </div>
        <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">Create New Event</h1>
        <p className="mt-1 text-sm text-slate-500">
          Fill in the basic event details below. Next, you can customize the landing page, form, and ticket categories.
        </p>
      </div>

      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Event Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. TechFest 2027"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Custom Public URL Slug (optional)
            </label>
            <div className="mt-1 flex items-center rounded-xl border border-slate-300 bg-slate-50 px-3">
              <span className="text-xs text-slate-400">/event/</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="auto-generated-from-name"
                className="w-full bg-transparent py-2 pl-1 text-sm focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Description *</label>
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what attendees will learn or experience..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Event Date *</label>
            <input
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Start Time *</label>
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">End Time *</label>
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Event Format *</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as 'OFFLINE' | 'ONLINE' | 'HYBRID')}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            >
              <option value="OFFLINE">Offline (In-Person)</option>
              <option value="ONLINE">Online (Virtual)</option>
              <option value="HYBRID">Hybrid</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">
              {mode === 'ONLINE' ? 'Meeting / Stream Platform Link *' : 'Venue / Location *'}
            </label>
            <input
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder={
                mode === 'ONLINE'
                  ? 'e.g. Zoom / Google Meet link (shared on pass)'
                  : 'e.g. Main Auditorium, Convention Centre'
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Organizer Details *</label>
            <input
              type="text"
              required
              value={organizerDetails}
              onChange={(e) => setOrganizerDetails(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Contact Email *</label>
            <input
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Contact Phone *</label>
            <input
              type="tel"
              required
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Max Event Capacity *</label>
            <input
              type="number"
              min={1}
              required
              value={maxCapacity}
              onChange={(e) => setMaxCapacity(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Registration Opens *</label>
            <input
              type="datetime-local"
              required
              value={registrationStart}
              onChange={(e) => setRegistrationStart(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Registration Closes *</label>
            <input
              type="datetime-local"
              required
              value={registrationEnd}
              onChange={(e) => setRegistrationEnd(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="space-y-4 border-t border-slate-100 pt-5">
          <h3 className="text-sm font-bold text-slate-800">Event Media</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs hover:bg-slate-100">
              <ImagePlus className="mb-1.5 h-5 w-5 text-indigo-600" />
              <span className="font-semibold text-slate-700">
                {bannerFile ? bannerFile.name : 'Upload Event Banner'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
              />
            </label>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs hover:bg-slate-100">
              <ImagePlus className="mb-1.5 h-5 w-5 text-indigo-600" />
              <span className="font-semibold text-slate-700">
                {logoFile ? logoFile.name : 'Upload Event Logo'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
              />
            </label>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs hover:bg-slate-100">
              <ImagePlus className="mb-1.5 h-5 w-5 text-indigo-600" />
              <span className="font-semibold text-slate-700">
                {galleryFiles.length > 0
                  ? `${galleryFiles.length} gallery image(s)`
                  : 'Gallery Images (Bonus)'}
              </span>
              <input
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => setGalleryFiles(Array.from(e.target.files || []))}
              />
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Promotional Video Link (Bonus — YouTube, Vimeo, or MP4 URL)
            </label>
            <input
              type="url"
              value={promoVideoUrl}
              onChange={(e) => setPromoVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            {loading ? 'Creating Event...' : 'Continue to Landing Page Builder'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
