import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  FileUp,
  Globe,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  Ticket,
  Users,
  Video,
} from 'lucide-react';
import {
  EventItem,
  FormField,
  LandingPageConfig,
  LandingSection,
  PublicAvailability,
} from '../types';

interface LandingPageRendererProps {
  event: EventItem;
  config: LandingPageConfig;
  formSchema: FormField[];
  availability: PublicAvailability;
  previewMode?: boolean;
  submitting?: boolean;
  submitError?: string | null;
  serverFieldErrors?: Record<string, string>;
  onSubmitRegistration?: (payload: {
    ticketCategoryId: string;
    values: Record<string, string | string[]>;
    files: Record<string, File>;
  }) => Promise<void> | void;
}

function getEmbedVideoUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
    }
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.slice(1);
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    if (parsed.hostname.includes('vimeo.com')) {
      const id = parsed.pathname.replace('/', '');
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function LandingPageRenderer({
  event,
  config,
  formSchema,
  availability,
  previewMode = false,
  submitting = false,
  submitError = null,
  serverFieldErrors = {},
  onSubmitRegistration,
}: LandingPageRendererProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(() => {
    const firstAvailable = availability.categories.find((c) => !c.isSoldOut);
    return firstAvailable?.id || availability.categories[0]?.id || '';
  });
  const [formValues, setFormValues] = useState<Record<string, string | string[]>>({});
  const [formFiles, setFormFiles] = useState<Record<string, File>>({});
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [previewToast, setPreviewToast] = useState<string | null>(null);
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, mins: 0 });

  useEffect(() => {
    const firstAvail = availability.categories.find((c) => !c.isSoldOut);
    if (!selectedCategoryId && (firstAvail || availability.categories[0])) {
      setSelectedCategoryId((firstAvail || availability.categories[0]).id);
    }
  }, [availability.categories, selectedCategoryId]);

  useEffect(() => {
    const updateCountdown = () => {
      const target = new Date(event.eventDate).getTime();
      const diff = Math.max(0, target - Date.now());
      setCountdown({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        mins: Math.floor((diff / (1000 * 60)) % 60),
      });
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 60000);
    return () => clearInterval(timer);
  }, [event.eventDate]);

  const radiusClass = useMemo(() => {
    if (config.theme.borderRadius === 'sharp') return 'rounded-none';
    if (config.theme.borderRadius === 'pill') return 'rounded-3xl';
    return 'rounded-2xl';
  }, [config.theme.borderRadius]);

  const btnRadiusClass = useMemo(() => {
    if (config.theme.borderRadius === 'sharp') return 'rounded-none';
    if (config.theme.borderRadius === 'pill') return 'rounded-full';
    return 'rounded-xl';
  }, [config.theme.borderRadius]);

  const bannerImage = config.customBannerUrl || event.bannerUrl;
  const formattedDate = new Date(event.eventDate).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const mergedErrors = { ...clientErrors, ...serverFieldErrors };

  const validateClientForm = (): boolean => {
    const errors: Record<string, string> = {};
    for (const field of formSchema) {
      if (field.type === 'file') {
        if (field.required && !formFiles[field.id]) {
          errors[field.id] = `${field.label} is required`;
        }
        continue;
      }

      const raw = formValues[field.id];
      if (field.type === 'checkbox') {
        const arr = Array.isArray(raw) ? raw : [];
        if (field.required && arr.length === 0) {
          errors[field.id] = `Select at least one option for ${field.label}`;
        }
        continue;
      }

      const str = typeof raw === 'string' ? raw.trim() : '';
      if (field.required && !str) {
        errors[field.id] = `${field.label} is required`;
        continue;
      }
      if (!str) continue;

      if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
        errors[field.id] = 'Enter a valid email address';
      }
      if (field.type === 'phone' && !/^[+]?[\d\s().-]{7,20}$/.test(str)) {
        errors[field.id] = 'Enter a valid phone number';
      }
      if (field.type === 'number') {
        const num = Number(str);
        if (Number.isNaN(num)) {
          errors[field.id] = 'Must be a valid number';
        } else {
          if (field.validation?.min !== undefined && num < field.validation.min) {
            errors[field.id] = `Minimum value is ${field.validation.min}`;
          }
          if (field.validation?.max !== undefined && num > field.validation.max) {
            errors[field.id] = `Maximum value is ${field.validation.max}`;
          }
        }
      }
      if ((field.type === 'short_text' || field.type === 'long_text') && field.validation) {
        if (
          field.validation.minLength !== undefined &&
          str.length < field.validation.minLength
        ) {
          errors[field.id] = `Must be at least ${field.validation.minLength} characters`;
        }
        if (
          field.validation.maxLength !== undefined &&
          str.length > field.validation.maxLength
        ) {
          errors[field.id] = `Must be at most ${field.validation.maxLength} characters`;
        }
      }
    }

    setClientErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateClientForm()) return;

    if (previewMode) {
      setPreviewToast('Preview mode: form validation passed! Publish the event to accept live registrations.');
      setTimeout(() => setPreviewToast(null), 4000);
      return;
    }

    if (onSubmitRegistration && selectedCategoryId) {
      await onSubmitRegistration({
        ticketCategoryId: selectedCategoryId,
        values: formValues,
        files: formFiles,
      });
    }
  };

  const scrollToRegister = () => {
    const el = document.getElementById('register-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const renderSection = (section: LandingSection) => {
    if (!section.enabled) return null;

    const cardStyle = {
      backgroundColor: config.theme.surfaceColor,
      color: config.theme.textColor,
    };

    switch (section.type) {
      case 'about':
        return (
          <section key={section.id} className={`${radiusClass} border border-slate-200/80 p-6 sm:p-8 shadow-sm`} style={cardStyle}>
            <h2 className="text-xl font-bold sm:text-2xl">{section.title}</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed opacity-85 sm:text-base">
              {section.data.content || event.description}
            </p>
            {section.data.customImageUrl && (
              <img
                src={section.data.customImageUrl}
                alt={section.title}
                className={`mt-5 max-h-80 w-full object-cover ${radiusClass}`}
              />
            )}
          </section>
        );

      case 'schedule':
        return (
          <section key={section.id} className={`${radiusClass} border border-slate-200/80 p-6 sm:p-8 shadow-sm`} style={cardStyle}>
            <h2 className="text-xl font-bold sm:text-2xl">{section.title}</h2>
            <div className="mt-5 space-y-4">
              {(section.data.items || []).length === 0 ? (
                <p className="text-sm opacity-70">Schedule details will be announced soon.</p>
              ) : (
                (section.data.items || []).map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200/70 p-4 sm:flex-row sm:items-start sm:gap-5"
                  >
                    <span
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-white"
                      style={{ backgroundColor: config.theme.primaryColor }}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {item.time}
                    </span>
                    <div>
                      <h3 className="font-semibold">{item.title}</h3>
                      {item.speaker && (
                        <p className="mt-0.5 text-xs font-medium opacity-75">By {item.speaker}</p>
                      )}
                      {item.description && (
                        <p className="mt-1 text-sm opacity-80">{item.description}</p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        );

      case 'speakers':
        return (
          <section key={section.id} className={`${radiusClass} border border-slate-200/80 p-6 sm:p-8 shadow-sm`} style={cardStyle}>
            <h2 className="text-xl font-bold sm:text-2xl">{section.title}</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {(section.data.speakers || []).map((spk) => (
                <div key={spk.id} className="flex items-start gap-4 rounded-xl border border-slate-200/70 p-4">
                  {spk.imageUrl ? (
                    <img
                      src={spk.imageUrl}
                      alt={spk.name}
                      className="h-14 w-14 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white"
                      style={{ backgroundColor: config.theme.primaryColor }}
                    >
                      {spk.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 className="font-bold">{spk.name}</h3>
                    <p className="text-xs font-medium" style={{ color: config.theme.primaryColor }}>
                      {spk.role}
                    </p>
                    {spk.bio && <p className="mt-1.5 text-xs leading-relaxed opacity-80">{spk.bio}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );

      case 'sponsors':
        return (
          <section key={section.id} className={`${radiusClass} border border-slate-200/80 p-6 sm:p-8 shadow-sm`} style={cardStyle}>
            <h2 className="text-xl font-bold sm:text-2xl">{section.title}</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(section.data.sponsors || []).map((sp) => (
                <div
                  key={sp.id}
                  className="flex flex-col items-center justify-center rounded-xl border border-slate-200/70 p-4 text-center"
                >
                  {sp.logoUrl && (
                    <img src={sp.logoUrl} alt={sp.name} className="mb-2 h-12 object-contain" />
                  )}
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: config.theme.accentColor }}
                  >
                    {sp.tier}
                  </span>
                  <p className="mt-2 font-semibold">{sp.name}</p>
                  {sp.website && (
                    <a
                      href={sp.website}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs underline opacity-75 hover:opacity-100"
                    >
                      Visit <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </section>
        );

      case 'venue':
        return (
          <section key={section.id} className={`${radiusClass} border border-slate-200/80 p-6 sm:p-8 shadow-sm`} style={cardStyle}>
            <h2 className="text-xl font-bold sm:text-2xl">{section.title}</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0" style={{ color: config.theme.primaryColor }} />
                <div>
                  <p className="font-semibold">{event.venue}</p>
                  <p className="text-xs opacity-70">Mode: {event.mode}</p>
                </div>
              </div>
              {section.data.venueNotes && (
                <p className="whitespace-pre-line opacity-85">{section.data.venueNotes}</p>
              )}
              {section.data.directionsUrl && (
                <a
                  href={section.data.directionsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold underline"
                  style={{ color: config.theme.primaryColor }}
                >
                  Open Map / Join Link <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
          </section>
        );

      case 'faqs':
        return (
          <section key={section.id} className={`${radiusClass} border border-slate-200/80 p-6 sm:p-8 shadow-sm`} style={cardStyle}>
            <h2 className="text-xl font-bold sm:text-2xl">{section.title}</h2>
            <div className="mt-4 divide-y divide-slate-200/80">
              {(section.data.faqs || []).map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id} className="py-3">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="flex w-full items-center justify-between text-left text-sm font-semibold sm:text-base"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {isOpen && <p className="mt-2 text-sm opacity-80">{faq.answer}</p>}
                  </div>
                );
              })}
            </div>
          </section>
        );

      case 'contact':
        return (
          <section key={section.id} className={`${radiusClass} border border-slate-200/80 p-6 sm:p-8 shadow-sm`} style={cardStyle}>
            <h2 className="text-xl font-bold sm:text-2xl">{section.title}</h2>
            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 shrink-0" style={{ color: config.theme.primaryColor }} />
                <span>{section.data.contactName || event.organizerDetails}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0" style={{ color: config.theme.primaryColor }} />
                <span>{section.data.contactEmail || event.contactEmail}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0" style={{ color: config.theme.primaryColor }} />
                <span>{section.data.contactPhone || event.contactPhone}</span>
              </div>
              {section.data.websiteUrl && (
                <div className="flex items-center gap-2.5">
                  <Globe className="h-4 w-4 shrink-0" style={{ color: config.theme.primaryColor }} />
                  <a
                    href={section.data.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {section.data.websiteUrl}
                  </a>
                </div>
              )}
            </div>
          </section>
        );
    }
  };

  const renderFieldInput = (field: FormField) => {
    const error = mergedErrors[field.id];
    const baseInputClass =
      'mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    const updateVal = (val: string | string[]) => {
      setFormValues((prev) => ({ ...prev, [field.id]: val }));
      setClientErrors((prev) => {
        const next = { ...prev };
        delete next[field.id];
        return next;
      });
    };

    switch (field.type) {
      case 'long_text':
        return (
          <textarea
            rows={3}
            value={String(formValues[field.id] || '')}
            onChange={(e) => updateVal(e.target.value)}
            placeholder={field.placeholder || ''}
            className={baseInputClass}
          />
        );

      case 'dropdown':
        return (
          <select
            value={String(formValues[field.id] || '')}
            onChange={(e) => updateVal(e.target.value)}
            className={baseInputClass}
          >
            <option value="">Select an option...</option>
            {(field.options || []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        );

      case 'radio':
        return (
          <div className="mt-2 space-y-2">
            {(field.options || []).map((opt) => (
              <label key={opt} className="flex items-center gap-2.5 text-sm">
                <input
                  type="radio"
                  name={field.id}
                  value={opt}
                  checked={formValues[field.id] === opt}
                  onChange={() => updateVal(opt)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        );

      case 'checkbox': {
        const selected = Array.isArray(formValues[field.id])
          ? (formValues[field.id] as string[])
          : [];
        return (
          <div className="mt-2 space-y-2">
            {(field.options || []).map((opt) => {
              const checked = selected.includes(opt);
              return (
                <label key={opt} className="flex items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...selected, opt]
                        : selected.filter((item) => item !== opt);
                      updateVal(next);
                    }}
                    className="h-4 w-4 rounded accent-indigo-600"
                  />
                  <span>{opt}</span>
                </label>
              );
            })}
          </div>
        );
      }

      case 'file':
        return (
          <div className="mt-1.5">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 hover:bg-slate-100">
              <span className="inline-flex items-center gap-2 truncate">
                <FileUp className="h-4 w-4 shrink-0 text-indigo-600" />
                {formFiles[field.id]?.name || 'Choose PDF, image, or document (max 5MB)'}
              </span>
              <input
                type="file"
                className="hidden"
                accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setFormFiles((prev) => ({ ...prev, [field.id]: file }));
                    setClientErrors((prev) => {
                      const next = { ...prev };
                      delete next[field.id];
                      return next;
                    });
                  }
                }}
              />
            </label>
          </div>
        );

      default:
        return (
          <input
            type={
              field.type === 'email'
                ? 'email'
                : field.type === 'phone'
                  ? 'tel'
                  : field.type === 'number'
                    ? 'number'
                    : field.type === 'date'
                      ? 'date'
                      : 'text'
            }
            value={String(formValues[field.id] || '')}
            onChange={(e) => updateVal(e.target.value)}
            placeholder={field.placeholder || ''}
            className={baseInputClass}
          />
        );
    }

    return error ? null : null;
  };

  const renderHero = () => {
    const metaBadges = (
      <div className="mt-5 flex flex-wrap gap-2.5 text-xs font-medium sm:text-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
          <Calendar className="h-4 w-4" />
          {formattedDate}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
          <Clock className="h-4 w-4" />
          {event.startTime} – {event.endTime}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
          <MapPin className="h-4 w-4" />
          {event.venue} ({event.mode})
        </span>
      </div>
    );

    if (config.templateId === 'editorial-split') {
      return (
        <div className="border-b border-slate-200/80" style={{ backgroundColor: config.theme.surfaceColor }}>
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:items-center lg:px-8">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider text-white" style={{ backgroundColor: config.theme.primaryColor }}>
                {event.category} • {event.mode}
              </div>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl" style={{ color: config.theme.textColor }}>
                {config.heroHeading || event.name}
              </h1>
              <p className="mt-4 text-base leading-relaxed opacity-80 sm:text-lg" style={{ color: config.theme.textColor }}>
                {config.heroSubheading}
              </p>
              <div className="mt-5 space-y-1.5 text-sm" style={{ color: config.theme.textColor }}>
                <p className="flex items-center gap-2"><Calendar className="h-4 w-4" style={{ color: config.theme.primaryColor }} /> {formattedDate} • {event.startTime} – {event.endTime}</p>
                <p className="flex items-center gap-2"><MapPin className="h-4 w-4" style={{ color: config.theme.primaryColor }} /> {event.venue}</p>
              </div>
              <button
                type="button"
                onClick={scrollToRegister}
                className={`mt-6 inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-white shadow-md transition hover:opacity-95 ${btnRadiusClass}`}
                style={{ backgroundColor: config.theme.primaryColor }}
              >
                <Ticket className="h-4 w-4" />
                {config.ctaText || 'Register Now'}
              </button>
            </div>
            <div className={`overflow-hidden border border-slate-200 bg-slate-100 shadow-lg ${radiusClass}`}>
              {bannerImage ? (
                <img src={bannerImage} alt={event.name} className="h-72 w-full object-cover sm:h-96" />
              ) : (
                <div
                  className="flex h-72 flex-col items-center justify-center p-8 text-center text-white sm:h-96"
                  style={{
                    background: `linear-gradient(135deg, ${config.theme.primaryColor}, ${config.theme.accentColor})`,
                  }}
                >
                  <Sparkles className="h-12 w-12 opacity-90" />
                  <p className="mt-3 text-xl font-bold">{event.organization?.name || event.organizerDetails}</p>
                  <p className="mt-1 text-sm opacity-85">Free Community Registration</p>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (config.templateId === 'minimal-conference') {
      return (
        <div className="border-b border-slate-200/80 py-14 text-center" style={{ backgroundColor: config.theme.surfaceColor, color: config.theme.textColor }}>
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            {event.logoUrl && (
              <img src={event.logoUrl} alt={event.name} className="mx-auto mb-5 h-16 w-16 rounded-2xl object-cover shadow-sm" />
            )}
            <span
              className="inline-block rounded-full px-3.5 py-1 text-xs font-semibold uppercase tracking-widest"
              style={{
                backgroundColor: `${config.theme.primaryColor}18`,
                color: config.theme.primaryColor,
              }}
            >
              {event.category} • {formattedDate}
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
              {config.heroHeading || event.name}
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base opacity-80 sm:text-lg">
              {config.heroSubheading}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-4 text-sm opacity-85">
              <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" /> {event.startTime} – {event.endTime}</span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" /> {event.venue}</span>
            </div>
            <button
              type="button"
              onClick={scrollToRegister}
              className={`mt-7 inline-flex items-center gap-2 px-7 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 ${btnRadiusClass}`}
              style={{ backgroundColor: config.theme.primaryColor }}
            >
              {config.ctaText || 'Register Free'}
            </button>
          </div>
        </div>
      );
    }

    // Default: modern-hero
    return (
      <div
        className="relative overflow-hidden text-white"
        style={{
          background: bannerImage
            ? '#0f172a'
            : `linear-gradient(135deg, ${config.theme.primaryColor} 0%, ${config.theme.accentColor} 100%)`,
        }}
      >
        {bannerImage && (
          <>
            <img
              src={bannerImage}
              alt={event.name}
              className="absolute inset-0 h-full w-full object-cover opacity-40"
            />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(120deg, ${config.theme.primaryColor}D9 0%, #0f172aCC 100%)`,
              }}
            />
          </>
        )}
        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-wrap items-center gap-3">
            {event.logoUrl && (
              <img
                src={event.logoUrl}
                alt={event.name}
                className="h-12 w-12 rounded-xl border border-white/25 bg-white object-cover p-0.5"
              />
            )}
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider backdrop-blur-sm">
              {event.category}
            </span>
            <span className="rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-semibold text-emerald-100">
              Free Entry • {availability.remainingCapacity} seats left
            </span>
          </div>

          <h1 className="mt-5 max-w-3xl text-3xl font-extrabold tracking-tight sm:text-5xl">
            {config.heroHeading || event.name}
          </h1>
          <p className="mt-4 max-w-2xl text-base text-white/90 sm:text-lg">
            {config.heroSubheading}
          </p>

          {metaBadges}

          <div className="mt-7 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={scrollToRegister}
              className={`inline-flex items-center gap-2 bg-white px-6 py-3 text-sm font-bold text-slate-900 shadow-lg transition hover:bg-slate-100 ${btnRadiusClass}`}
            >
              <Ticket className="h-4 w-4" style={{ color: config.theme.primaryColor }} />
              {config.ctaText || 'Reserve Your Seat'}
            </button>

            {config.theme.showCountdown && (
              <div className="flex items-center gap-3 rounded-xl bg-black/25 px-4 py-2 text-xs backdrop-blur-sm">
                <div>
                  <span className="text-base font-bold">{countdown.days}</span>d
                </div>
                <div>
                  <span className="text-base font-bold">{countdown.hours}</span>h
                </div>
                <div>
                  <span className="text-base font-bold">{countdown.mins}</span>m
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const embedUrl = event.promoVideoUrl ? getEmbedVideoUrl(event.promoVideoUrl) : null;

  return (
    <div
      style={{
        backgroundColor: config.theme.backgroundColor,
        color: config.theme.textColor,
        fontFamily: `'${config.theme.fontFamily}', sans-serif`,
      }}
      className="min-h-screen pb-16"
    >
      {renderHero()}

      {config.highlights && config.highlights.length > 0 && (
        <div className="border-b border-slate-200/70" style={{ backgroundColor: config.theme.surfaceColor }}>
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-4 sm:px-6 lg:px-8">
            {config.highlights.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
                <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: config.theme.primaryColor }} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mx-auto mt-8 grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="space-y-6 lg:col-span-7">
          {config.sections.map((section) => renderSection(section))}

          {config.theme.showPromoVideo && event.promoVideoUrl && (
            <section
              className={`${radiusClass} border border-slate-200/80 p-6 shadow-sm`}
              style={{ backgroundColor: config.theme.surfaceColor }}
            >
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <Video className="h-5 w-5" style={{ color: config.theme.primaryColor }} />
                Event Promo Video
              </h2>
              <div className="mt-4 overflow-hidden rounded-xl bg-slate-900">
                {embedUrl ? (
                  <iframe
                    src={embedUrl}
                    title="Event promo video"
                    className="aspect-video w-full"
                    allowFullScreen
                  />
                ) : (
                  <video src={event.promoVideoUrl} controls className="aspect-video w-full" />
                )}
              </div>
            </section>
          )}

          {config.theme.showGallery && event.galleryImages && event.galleryImages.length > 0 && (
            <section
              className={`${radiusClass} border border-slate-200/80 p-6 shadow-sm`}
              style={{ backgroundColor: config.theme.surfaceColor }}
            >
              <h2 className="text-xl font-bold">Event Gallery</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {event.galleryImages.map((img, i) => (
                  <img
                    key={i}
                    src={img}
                    alt={`Gallery ${i + 1}`}
                    className="h-32 w-full rounded-xl object-cover"
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        <div id="register-section" className="lg:col-span-5">
          <div
            className={`sticky top-20 border border-slate-200/80 p-6 shadow-md ${radiusClass}`}
            style={{ backgroundColor: config.theme.surfaceColor }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Register for Free</h2>
                <p className="text-xs opacity-75">
                  {availability.remainingCapacity} of {event.maxCapacity} total seats remaining
                </p>
              </div>
              <span
                className="rounded-full px-3 py-1 text-xs font-bold text-white"
                style={{ backgroundColor: config.theme.primaryColor }}
              >
                FREE
              </span>
            </div>

            {previewToast && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                {previewToast}
              </div>
            )}

            {!availability.isOpen && !previewMode ? (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p className="font-semibold">Registrations Unavailable</p>
                <p className="mt-1 text-xs">{availability.closedReason}</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-5">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider opacity-75">
                    1. Choose Ticket Category
                  </label>
                  <div className="mt-2 space-y-2">
                    {availability.categories.map((cat) => {
                      const isSelected = selectedCategoryId === cat.id;
                      const disabled = !previewMode && cat.isSoldOut;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => setSelectedCategoryId(cat.id)}
                          className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                            disabled
                              ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-55'
                              : isSelected
                                ? 'border-2 bg-indigo-50/40'
                                : 'border-slate-200 hover:border-slate-300'
                          }`}
                          style={
                            isSelected && !disabled
                              ? { borderColor: config.theme.primaryColor }
                              : undefined
                          }
                        >
                          <div>
                            <p className="text-sm font-semibold">{cat.name}</p>
                            {cat.description && (
                              <p className="text-xs opacity-70">{cat.description}</p>
                            )}
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              cat.isSoldOut
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {cat.isSoldOut ? 'Sold out' : `${cat.remainingSeats} left`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-4 border-t border-slate-200/80 pt-4">
                  <p className="text-xs font-bold uppercase tracking-wider opacity-75">
                    2. Attendee Information
                  </p>
                  {formSchema.map((field) => (
                    <div key={field.id}>
                      <label className="block text-sm font-semibold">
                        {field.label}
                        {field.required && <span className="ml-1 text-rose-500">*</span>}
                      </label>
                      {field.helpText && (
                        <p className="text-xs opacity-65">{field.helpText}</p>
                      )}
                      {renderFieldInput(field)}
                      {mergedErrors[field.id] && (
                        <p className="mt-1 text-xs font-medium text-rose-600">
                          {mergedErrors[field.id]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {submitError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || (!previewMode && !selectedCategoryId)}
                  className={`w-full py-3 text-sm font-bold text-white shadow-md transition hover:opacity-95 disabled:opacity-60 ${btnRadiusClass}`}
                  style={{ backgroundColor: config.theme.primaryColor }}
                >
                  {submitting
                    ? 'Completing Registration...'
                    : previewMode
                      ? 'Test Form Validation (Preview)'
                      : 'Complete Free Registration'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
