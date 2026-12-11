import { useState } from 'react';
import { Plus, Save, Ticket, Trash2 } from 'lucide-react';
import { TicketCategory } from '../types';

interface TicketDraft {
  id?: string;
  name: string;
  description: string;
  quantity: number;
  registeredCount: number;
}

interface TicketBuilderProps {
  initialCategories: TicketCategory[];
  initialMaxCapacity: number;
  onSave: (payload: {
    maxCapacity: number;
    ticketCategories: Array<{ id?: string; name: string; description: string; quantity: number }>;
  }) => Promise<void>;
}

export function TicketBuilder({
  initialCategories,
  initialMaxCapacity,
  onSave,
}: TicketBuilderProps) {
  const [maxCapacity, setMaxCapacity] = useState(initialMaxCapacity);
  const [categories, setCategories] = useState<TicketDraft[]>(() =>
    initialCategories.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description || '',
      quantity: c.quantity,
      registeredCount: c._count?.registrations || 0,
    }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const addCategory = (presetName = 'VIP Pass') => {
    setCategories((prev) => [
      ...prev,
      { name: presetName, description: 'Free pass', quantity: 50, registeredCount: 0 },
    ]);
  };

  const handleSave = async () => {
    setError(null);
    setMessage(null);

    if (categories.length === 0) {
      setError('Add at least one ticket category.');
      return;
    }

    for (const c of categories) {
      if (!c.name.trim()) {
        setError('Every ticket category must have a name.');
        return;
      }
      if (c.quantity < Math.max(1, c.registeredCount)) {
        setError(`"${c.name}" quantity must be at least ${Math.max(1, c.registeredCount)}.`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSave({
        maxCapacity,
        ticketCategories: categories.map((c) => ({
          id: c.id,
          name: c.name.trim(),
          description: c.description.trim(),
          quantity: Number(c.quantity),
        })),
      });
      setMessage('Ticket categories and capacity saved!');
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save ticket categories.');
    } finally {
      setSaving(false);
    }
  };

  const sumCategories = categories.reduce((s, c) => s + Number(c.quantity || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Ticket Categories &amp; Capacity</h2>
          <p className="text-xs text-slate-500">
            All tickets are free. Control seat limits per category and overall event capacity.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {message && (
            <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              {message}
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Tickets'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <label className="block text-sm font-semibold text-slate-800">
          Maximum Registration Limit (Event-Wide Cap)
        </label>
        <p className="text-xs text-slate-500">
          Registrations automatically stop when total registrations reach this limit (combined category quantities: {sumCategories}).
        </p>
        <input
          type="number"
          min={1}
          value={maxCapacity}
          onChange={(e) => setMaxCapacity(Number(e.target.value))}
          className="mt-2 w-48 rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold"
        />
      </div>

      <div className="space-y-3">
        {categories.map((cat, index) => (
          <div
            key={cat.id || `new-${index}`}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ticket className="h-4 w-4 text-indigo-600" />
                <span className="text-sm font-bold text-slate-800">Category #{index + 1}</span>
                {cat.registeredCount > 0 && (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                    {cat.registeredCount} registered
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={categories.length <= 1 || cat.registeredCount > 0}
                onClick={() => setCategories((prev) => prev.filter((_, i) => i !== index))}
                title={
                  cat.registeredCount > 0
                    ? 'Cannot remove a category with existing registrations'
                    : 'Remove category'
                }
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Category Name</label>
                <input
                  type="text"
                  value={cat.name}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((c, i) => (i === index ? { ...c, name: e.target.value } : c))
                    )
                  }
                  placeholder="e.g. General, Student Pass, VIP"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Description</label>
                <input
                  type="text"
                  value={cat.description}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((c, i) => (i === index ? { ...c, description: e.target.value } : c))
                    )
                  }
                  placeholder="Who this pass is for"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Seat Quantity</label>
                <input
                  type="number"
                  min={Math.max(1, cat.registeredCount)}
                  value={cat.quantity}
                  onChange={(e) =>
                    setCategories((prev) =>
                      prev.map((c, i) =>
                        i === index ? { ...c, quantity: Number(e.target.value) } : c
                      )
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => addCategory('Student Pass')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" /> Add Student Pass
        </button>
        <button
          type="button"
          onClick={() => addCategory('VIP Pass')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" /> Add VIP Pass
        </button>
        <button
          type="button"
          onClick={() => addCategory('General')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
        >
          <Plus className="h-4 w-4" /> Add Custom Category
        </button>
      </div>
    </div>
  );
}
