import React, { useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  GripVertical,
  ImagePlus,
  Palette,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { uploadImageAsset } from '../lib/api';
import {
  EventItem,
  FontFamilyId,
  FormField,
  LandingPageConfig,
  LandingSection,
  PublicAvailability,
  SectionType,
  TemplateId,
} from '../types';
import { LandingPageRenderer } from './LandingPageRenderer';

interface LandingPageBuilderProps {
  event: EventItem;
  initialConfig: LandingPageConfig;
  formSchema: FormField[];
  onSave: (config: LandingPageConfig) => Promise<void>;
}

const TEMPLATES: Array<{ id: TemplateId; name: string; desc: string }> = [
  { id: 'modern-hero', name: 'Modern Hero', desc: 'Full-width gradient banner with countdown' },
  { id: 'editorial-split', name: 'Editorial Split', desc: 'Two-column magazine showcase hero' },
  { id: 'minimal-conference', name: 'Minimal Conference', desc: 'Clean centered typographic header' },
];

const FONTS: FontFamilyId[] = [
  'Plus Jakarta Sans',
  'Inter',
  'Space Grotesk',
  'Playfair Display',
  'Merriweather',
];

const COLOR_PRESETS = [
  { name: 'Indigo Cyan', primary: '#4f46e5', accent: '#06b6d4', bg: '#f8fafc', surface: '#ffffff', text: '#0f172a' },
  { name: 'Emerald Slate', primary: '#059669', accent: '#10b981', bg: '#f0fdf4', surface: '#ffffff', text: '#064e3b' },
  { name: 'Rose Amber', primary: '#e11d48', accent: '#f59e0b', bg: '#fff1f2', surface: '#ffffff', text: '#1e293b' },
  { name: 'Midnight Dark', primary: '#6366f1', accent: '#22d3ee', bg: '#0f172a', surface: '#1e293b', text: '#f8fafc' },
];

const AVAILABLE_SECTION_TYPES: Array<{ type: SectionType; label: string }> = [
  { type: 'about', label: 'About the Event' },
  { type: 'schedule', label: 'Event Schedule' },
  { type: 'speakers', label: 'Speakers / Guests' },
  { type: 'sponsors', label: 'Sponsors' },
  { type: 'venue', label: 'Venue Details' },
  { type: 'faqs', label: 'FAQs' },
  { type: 'contact', label: 'Contact Information' },
];

function SortableSectionCard({
  section,
  index,
  total,
  isExpanded,
  onToggleExpand,
  onToggleEnabled,
  onMove,
  onRemove,
  children,
}: {
  section: LandingSection;
  index: number;
  total: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onToggleEnabled: () => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="cursor-grab rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            title="Drag to reorder"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleExpand}
            className="truncate text-left text-sm font-semibold text-slate-800 hover:text-indigo-600"
          >
            {section.title}
          </button>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-500">
            {section.type}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <label className="mr-1 inline-flex cursor-pointer items-center gap-1 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={section.enabled}
              onChange={onToggleEnabled}
              className="h-3.5 w-3.5 rounded accent-indigo-600"
            />
            Show
          </label>
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
            title="Move up"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
            title="Move down"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            title="Remove section"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {isExpanded && <div className="border-t border-slate-100 p-3.5">{children}</div>}
    </div>
  );
}

export function LandingPageBuilder({
  event,
  initialConfig,
  formSchema,
  onSave,
}: LandingPageBuilderProps) {
  const [config, setConfig] = useState<LandingPageConfig>(initialConfig);
  const [activePanel, setActivePanel] = useState<'content' | 'sections' | 'theme'>('sections');
  const [expandedSectionId, setExpandedSectionId] = useState<string | null>(
    initialConfig.sections[0]?.id || null
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const previewAvailability: PublicAvailability = {
    isOpen: true,
    closedReason: null,
    totalRegistered: event._count?.registrations || 0,
    remainingCapacity: Math.max(1, event.maxCapacity - (event._count?.registrations || 0)),
    categories: (event.ticketCategories || []).map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      quantity: c.quantity,
      registered: c._count?.registrations || 0,
      remainingSeats: Math.max(0, c.quantity - (c._count?.registrations || 0)),
      isSoldOut: false,
    })),
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage(null);
    try {
      await onSave(config);
      setSaveMessage('Landing page saved successfully.');
      setTimeout(() => setSaveMessage(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleDragEnd = (evt: DragEndEvent) => {
    const { active, over } = evt;
    if (!over || active.id === over.id) return;
    setConfig((prev) => {
      const oldIndex = prev.sections.findIndex((s) => s.id === active.id);
      const newIndex = prev.sections.findIndex((s) => s.id === over.id);
      return {
        ...prev,
        sections: arrayMove(prev.sections, oldIndex, newIndex),
      };
    });
  };

  const moveSection = (index: number, dir: -1 | 1) => {
    setConfig((prev) => {
      const nextIndex = index + dir;
      if (nextIndex < 0 || nextIndex >= prev.sections.length) return prev;
      return { ...prev, sections: arrayMove(prev.sections, index, nextIndex) };
    });
  };

  const addSection = (type: SectionType) => {
    const labelMap: Record<SectionType, string> = {
      about: 'About the Event',
      schedule: 'Event Schedule',
      speakers: 'Speakers & Guests',
      sponsors: 'Sponsors & Partners',
      venue: 'Venue Details',
      faqs: 'Frequently Asked Questions',
      contact: 'Contact Information',
    };
    const newSec: LandingSection = {
      id: `sec-${type}-${Date.now()}`,
      type,
      title: labelMap[type],
      enabled: true,
      data:
        type === 'schedule'
          ? { items: [] }
          : type === 'speakers'
            ? { speakers: [] }
            : type === 'sponsors'
              ? { sponsors: [] }
              : type === 'faqs'
                ? { faqs: [] }
                : {},
    };
    setConfig((prev) => ({ ...prev, sections: [...prev.sections, newSec] }));
    setExpandedSectionId(newSec.id);
  };

  const updateSection = (id: string, updater: (sec: LandingSection) => LandingSection) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? updater(s) : s)),
    }));
  };

  const handleUploadBanner = async (file: File) => {
    setUploading(true);
    try {
      const url = await uploadImageAsset(file);
      setConfig((prev) => ({ ...prev, customBannerUrl: url }));
    } finally {
      setUploading(false);
    }
  };

  const renderSectionEditor = (sec: LandingSection) => {
    return (
      <div className="space-y-3 text-xs">
        <div>
          <label className="font-semibold text-slate-700">Section Heading</label>
          <input
            type="text"
            value={sec.title}
            onChange={(e) => updateSection(sec.id, (s) => ({ ...s, title: e.target.value }))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>

        {sec.type === 'about' && (
          <>
            <div>
              <label className="font-semibold text-slate-700">About Copy</label>
              <textarea
                rows={4}
                value={sec.data.content || ''}
                onChange={(e) =>
                  updateSection(sec.id, (s) => ({
                    ...s,
                    data: { ...s.data, content: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Optional Section Image</label>
              <div className="mt-1 flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium hover:bg-slate-100">
                  <ImagePlus className="h-3.5 w-3.5" />
                  Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await uploadImageAsset(f);
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: { ...s.data, customImageUrl: url },
                      }));
                    }}
                  />
                </label>
                {sec.data.customImageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: { ...s.data, customImageUrl: undefined },
                      }))
                    }
                    className="text-rose-600 underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {sec.type === 'schedule' && (
          <div className="space-y-2.5">
            {(sec.data.items || []).map((item, idx) => (
              <div key={item.id} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Session #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          items: (s.data.items || []).filter((it) => it.id !== item.id),
                        },
                      }))
                    }
                    className="text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    placeholder="Time (e.g. 10:00 AM - 11:00 AM)"
                    value={item.time}
                    onChange={(e) =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          items: (s.data.items || []).map((it) =>
                            it.id === item.id ? { ...it, time: e.target.value } : it
                          ),
                        },
                      }))
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1"
                  />
                  <input
                    placeholder="Speaker (optional)"
                    value={item.speaker || ''}
                    onChange={(e) =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          items: (s.data.items || []).map((it) =>
                            it.id === item.id ? { ...it, speaker: e.target.value } : it
                          ),
                        },
                      }))
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1"
                  />
                </div>
                <input
                  placeholder="Session title"
                  value={item.title}
                  onChange={(e) =>
                    updateSection(sec.id, (s) => ({
                      ...s,
                      data: {
                        ...s.data,
                        items: (s.data.items || []).map((it) =>
                          it.id === item.id ? { ...it, title: e.target.value } : it
                        ),
                      },
                    }))
                  }
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                />
                <input
                  placeholder="Short description"
                  value={item.description || ''}
                  onChange={(e) =>
                    updateSection(sec.id, (s) => ({
                      ...s,
                      data: {
                        ...s.data,
                        items: (s.data.items || []).map((it) =>
                          it.id === item.id ? { ...it, description: e.target.value } : it
                        ),
                      },
                    }))
                  }
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                updateSection(sec.id, (s) => ({
                  ...s,
                  data: {
                    ...s.data,
                    items: [
                      ...(s.data.items || []),
                      { id: `sch-${Date.now()}`, time: '12:00 PM', title: 'New Session', speaker: '', description: '' },
                    ],
                  },
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" /> Add Schedule Item
            </button>
          </div>
        )}

        {sec.type === 'speakers' && (
          <div className="space-y-2.5">
            {(sec.data.speakers || []).map((spk) => (
              <div key={spk.id} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">{spk.name || 'Speaker'}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          speakers: (s.data.speakers || []).filter((x) => x.id !== spk.id),
                        },
                      }))
                    }
                    className="text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    placeholder="Speaker Name"
                    value={spk.name}
                    onChange={(e) =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          speakers: (s.data.speakers || []).map((x) =>
                            x.id === spk.id ? { ...x, name: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1"
                  />
                  <input
                    placeholder="Role / Organization"
                    value={spk.role}
                    onChange={(e) =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          speakers: (s.data.speakers || []).map((x) =>
                            x.id === spk.id ? { ...x, role: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1"
                  />
                </div>
                <input
                  placeholder="Short bio"
                  value={spk.bio || ''}
                  onChange={(e) =>
                    updateSection(sec.id, (s) => ({
                      ...s,
                      data: {
                        ...s.data,
                        speakers: (s.data.speakers || []).map((x) =>
                          x.id === spk.id ? { ...x, bio: e.target.value } : x
                        ),
                      },
                    }))
                  }
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium">
                  <ImagePlus className="h-3 w-3" />
                  {spk.imageUrl ? 'Change Photo' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await uploadImageAsset(f);
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          speakers: (s.data.speakers || []).map((x) =>
                            x.id === spk.id ? { ...x, imageUrl: url } : x
                          ),
                        },
                      }));
                    }}
                  />
                </label>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                updateSection(sec.id, (s) => ({
                  ...s,
                  data: {
                    ...s.data,
                    speakers: [
                      ...(s.data.speakers || []),
                      { id: `spk-${Date.now()}`, name: 'Guest Speaker', role: 'Industry Expert', bio: '' },
                    ],
                  },
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" /> Add Speaker
            </button>
          </div>
        )}

        {sec.type === 'sponsors' && (
          <div className="space-y-2.5">
            {(sec.data.sponsors || []).map((sp) => (
              <div key={sp.id} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">{sp.name || 'Sponsor'}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          sponsors: (s.data.sponsors || []).filter((x) => x.id !== sp.id),
                        },
                      }))
                    }
                    className="text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    placeholder="Sponsor Name"
                    value={sp.name}
                    onChange={(e) =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          sponsors: (s.data.sponsors || []).map((x) =>
                            x.id === sp.id ? { ...x, name: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1"
                  />
                  <input
                    placeholder="Tier (Gold, Silver...)"
                    value={sp.tier}
                    onChange={(e) =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          sponsors: (s.data.sponsors || []).map((x) =>
                            x.id === sp.id ? { ...x, tier: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    placeholder="Website URL (optional)"
                    value={sp.website || ''}
                    onChange={(e) =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: {
                          ...s.data,
                          sponsors: (s.data.sponsors || []).map((x) =>
                            x.id === sp.id ? { ...x, website: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    className="flex-1 rounded border border-slate-300 bg-white px-2 py-1"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium">
                    <ImagePlus className="h-3 w-3" /> Logo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const url = await uploadImageAsset(f);
                        updateSection(sec.id, (s) => ({
                          ...s,
                          data: {
                            ...s.data,
                            sponsors: (s.data.sponsors || []).map((x) =>
                              x.id === sp.id ? { ...x, logoUrl: url } : x
                            ),
                          },
                        }));
                      }}
                    />
                  </label>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                updateSection(sec.id, (s) => ({
                  ...s,
                  data: {
                    ...s.data,
                    sponsors: [
                      ...(s.data.sponsors || []),
                      { id: `sp-${Date.now()}`, name: 'Partner Inc.', tier: 'Community Partner' },
                    ],
                  },
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" /> Add Sponsor
            </button>
          </div>
        )}

        {sec.type === 'venue' && (
          <div className="space-y-2">
            <div>
              <label className="font-semibold text-slate-700">Venue / Joining Instructions</label>
              <textarea
                rows={3}
                value={sec.data.venueNotes || ''}
                onChange={(e) =>
                  updateSection(sec.id, (s) => ({
                    ...s,
                    data: { ...s.data, venueNotes: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Google Maps / Meeting Link</label>
              <input
                placeholder="https://maps.google.com/..."
                value={sec.data.directionsUrl || ''}
                onChange={(e) =>
                  updateSection(sec.id, (s) => ({
                    ...s,
                    data: { ...s.data, directionsUrl: e.target.value },
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </div>
          </div>
        )}

        {sec.type === 'faqs' && (
          <div className="space-y-2.5">
            {(sec.data.faqs || []).map((faq) => (
              <div key={faq.id} className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-600">FAQ Item</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSection(sec.id, (s) => ({
                        ...s,
                        data: { ...s.data, faqs: (s.data.faqs || []).filter((f) => f.id !== faq.id) },
                      }))
                    }
                    className="text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
                <input
                  placeholder="Question"
                  value={faq.question}
                  onChange={(e) =>
                    updateSection(sec.id, (s) => ({
                      ...s,
                      data: {
                        ...s.data,
                        faqs: (s.data.faqs || []).map((f) =>
                          f.id === faq.id ? { ...f, question: e.target.value } : f
                        ),
                      },
                    }))
                  }
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                />
                <textarea
                  rows={2}
                  placeholder="Answer"
                  value={faq.answer}
                  onChange={(e) =>
                    updateSection(sec.id, (s) => ({
                      ...s,
                      data: {
                        ...s.data,
                        faqs: (s.data.faqs || []).map((f) =>
                          f.id === faq.id ? { ...f, answer: e.target.value } : f
                        ),
                      },
                    }))
                  }
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                updateSection(sec.id, (s) => ({
                  ...s,
                  data: {
                    ...s.data,
                    faqs: [
                      ...(s.data.faqs || []),
                      { id: `faq-${Date.now()}`, question: 'New Question?', answer: 'Answer here.' },
                    ],
                  },
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" /> Add FAQ
            </button>
          </div>
        )}

        {sec.type === 'contact' && (
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              placeholder="Contact Person / Org"
              value={sec.data.contactName || ''}
              onChange={(e) =>
                updateSection(sec.id, (s) => ({
                  ...s,
                  data: { ...s.data, contactName: e.target.value },
                }))
              }
              className="rounded border border-slate-300 px-2 py-1.5"
            />
            <input
              placeholder="Contact Email"
              value={sec.data.contactEmail || ''}
              onChange={(e) =>
                updateSection(sec.id, (s) => ({
                  ...s,
                  data: { ...s.data, contactEmail: e.target.value },
                }))
              }
              className="rounded border border-slate-300 px-2 py-1.5"
            />
            <input
              placeholder="Contact Phone"
              value={sec.data.contactPhone || ''}
              onChange={(e) =>
                updateSection(sec.id, (s) => ({
                  ...s,
                  data: { ...s.data, contactPhone: e.target.value },
                }))
              }
              className="rounded border border-slate-300 px-2 py-1.5"
            />
            <input
              placeholder="Website URL (optional)"
              value={sec.data.websiteUrl || ''}
              onChange={(e) =>
                updateSection(sec.id, (s) => ({
                  ...s,
                  data: { ...s.data, websiteUrl: e.target.value },
                }))
              }
              className="rounded border border-slate-300 px-2 py-1.5"
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Landing Page Builder</h2>
          <p className="text-xs text-slate-500">
            Drag sections or use arrows to reorder, customize theme, and preview live before publishing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {saveMessage && (
            <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              {saveMessage}
            </span>
          )}
          <button
            type="button"
            onClick={() => setFullPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-4 w-4" />
            Full Preview
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Page'}
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div className="grid grid-cols-3 rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActivePanel('sections')}
              className={`rounded-lg py-2 transition ${
                activePanel === 'sections' ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              Sections
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('content')}
              className={`rounded-lg py-2 transition ${
                activePanel === 'content' ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              Hero &amp; Template
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('theme')}
              className={`rounded-lg py-2 transition ${
                activePanel === 'theme' ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              Colors &amp; Fonts
            </button>
          </div>

          {activePanel === 'content' && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Layout Template
                </label>
                <div className="mt-2 space-y-2">
                  {TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setConfig((p) => ({ ...p, templateId: tpl.id }))}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        config.templateId === tpl.id
                          ? 'border-indigo-600 bg-indigo-50/50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900">{tpl.name}</p>
                      <p className="text-xs text-slate-500">{tpl.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Hero Heading</label>
                <input
                  type="text"
                  value={config.heroHeading}
                  onChange={(e) => setConfig((p) => ({ ...p, heroHeading: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Hero Subheading</label>
                <textarea
                  rows={3}
                  value={config.heroSubheading}
                  onChange={(e) => setConfig((p) => ({ ...p, heroSubheading: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Primary Button Text</label>
                <input
                  type="text"
                  value={config.ctaText}
                  onChange={(e) => setConfig((p) => ({ ...p, ctaText: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Custom Hero Banner</label>
                <div className="mt-1 flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <ImagePlus className="h-4 w-4" />
                    {uploading ? 'Uploading...' : 'Upload Custom Banner'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadBanner(f);
                      }}
                    />
                  </label>
                  {config.customBannerUrl && (
                    <button
                      type="button"
                      onClick={() => setConfig((p) => ({ ...p, customBannerUrl: undefined }))}
                      className="text-xs text-rose-600 underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Event Highlights</label>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((p) => ({ ...p, highlights: [...p.highlights, 'New highlight'] }))
                    }
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    + Add
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {config.highlights.map((h, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        value={h}
                        onChange={(e) =>
                          setConfig((p) => ({
                            ...p,
                            highlights: p.highlights.map((item, idx) =>
                              idx === i ? e.target.value : item
                            ),
                          }))
                        }
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((p) => ({
                            ...p,
                            highlights: p.highlights.filter((_, idx) => idx !== i),
                          }))
                        }
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activePanel === 'sections' && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Page Sections (Drag or Use Arrows)
                </span>
              </div>

              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={config.sections.map((s) => s.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-2.5">
                    {config.sections.map((sec, idx) => (
                      <SortableSectionCard
                        key={sec.id}
                        section={sec}
                        index={idx}
                        total={config.sections.length}
                        isExpanded={expandedSectionId === sec.id}
                        onToggleExpand={() =>
                          setExpandedSectionId((prev) => (prev === sec.id ? null : sec.id))
                        }
                        onToggleEnabled={() =>
                          updateSection(sec.id, (s) => ({ ...s, enabled: !s.enabled }))
                        }
                        onMove={(dir) => moveSection(idx, dir)}
                        onRemove={() =>
                          setConfig((p) => ({
                            ...p,
                            sections: p.sections.filter((s) => s.id !== sec.id),
                          }))
                        }
                      >
                        {renderSectionEditor(sec)}
                      </SortableSectionCard>
                    ))}
                  </div>
                </SortableContext>
              </DndContext>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold text-slate-600">Add Section</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {AVAILABLE_SECTION_TYPES.map((st) => (
                    <button
                      key={st.type}
                      type="button"
                      onClick={() => addSection(st.type)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <Plus className="h-3 w-3" /> {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activePanel === 'theme' && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Palette className="h-3.5 w-3.5" /> Quick Color Palettes
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        setConfig((p) => ({
                          ...p,
                          theme: {
                            ...p.theme,
                            primaryColor: preset.primary,
                            accentColor: preset.accent,
                            backgroundColor: preset.bg,
                            surfaceColor: preset.surface,
                            textColor: preset.text,
                          },
                        }))
                      }
                      className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 text-left text-xs font-medium hover:bg-slate-50"
                    >
                      <span
                        className="h-5 w-5 rounded-full border border-black/10"
                        style={{ backgroundColor: preset.primary }}
                      />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-semibold text-slate-700">Primary Color</label>
                  <input
                    type="color"
                    value={config.theme.primaryColor}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        theme: { ...p.theme, primaryColor: e.target.value },
                      }))
                    }
                    className="mt-1 h-9 w-full cursor-pointer rounded border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Accent Color</label>
                  <input
                    type="color"
                    value={config.theme.accentColor}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        theme: { ...p.theme, accentColor: e.target.value },
                      }))
                    }
                    className="mt-1 h-9 w-full cursor-pointer rounded border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Page Background</label>
                  <input
                    type="color"
                    value={config.theme.backgroundColor}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        theme: { ...p.theme, backgroundColor: e.target.value },
                      }))
                    }
                    className="mt-1 h-9 w-full cursor-pointer rounded border border-slate-300"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Card Surface</label>
                  <input
                    type="color"
                    value={config.theme.surfaceColor}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        theme: { ...p.theme, surfaceColor: e.target.value },
                      }))
                    }
                    className="mt-1 h-9 w-full cursor-pointer rounded border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Font Family</label>
                <select
                  value={config.theme.fontFamily}
                  onChange={(e) =>
                    setConfig((p) => ({
                      ...p,
                      theme: { ...p.theme, fontFamily: e.target.value as FontFamilyId },
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {FONTS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Corner Style</label>
                <div className="mt-1.5 grid grid-cols-3 gap-2 text-xs">
                  {(['sharp', 'rounded', 'pill'] as const).map((radius) => (
                    <button
                      key={radius}
                      type="button"
                      onClick={() =>
                        setConfig((p) => ({
                          ...p,
                          theme: { ...p.theme, borderRadius: radius },
                        }))
                      }
                      className={`rounded-lg border py-2 font-semibold capitalize ${
                        config.theme.borderRadius === radius
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {radius}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
                <label className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">Show Countdown Timer</span>
                  <input
                    type="checkbox"
                    checked={config.theme.showCountdown}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        theme: { ...p.theme, showCountdown: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">Show Promo Video Section</span>
                  <input
                    type="checkbox"
                    checked={config.theme.showPromoVideo}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        theme: { ...p.theme, showPromoVideo: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">Show Event Gallery</span>
                  <input
                    type="checkbox"
                    checked={config.theme.showGallery}
                    onChange={(e) =>
                      setConfig((p) => ({
                        ...p,
                        theme: { ...p.theme, showGallery: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 px-4 py-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                Live Interactive Preview
              </span>
              <span className="truncate font-mono text-[11px] text-slate-500">
                /event/{event.slug}
              </span>
            </div>
            <div className="max-h-[780px] overflow-y-auto">
              <LandingPageRenderer
                event={event}
                config={config}
                formSchema={formSchema}
                availability={previewAvailability}
                previewMode
              />
            </div>
          </div>
        </div>
      </div>

      {fullPreviewOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-xs">
          <div className="flex items-center justify-between bg-slate-950 px-6 py-3 text-white">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Eye className="h-4 w-4 text-indigo-400" />
              Full Page Preview — {event.name}
            </div>
            <button
              type="button"
              onClick={() => setFullPreviewOpen(false)}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
            >
              <X className="h-4 w-4" /> Close Preview
            </button>
          </div>
          <div className="flex-1 overflow-y-auto bg-white">
            <LandingPageRenderer
              event={event}
              config={config}
              formSchema={formSchema}
              availability={previewAvailability}
              previewMode
            />
          </div>
        </div>
      )}
    </div>
  );
}
