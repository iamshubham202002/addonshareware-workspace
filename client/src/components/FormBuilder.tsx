import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { FormField, FormFieldType } from '../types';

interface FormBuilderProps {
  initialSchema: FormField[];
  onSave: (schema: FormField[]) => Promise<void>;
}

const FIELD_TYPES: Array<{ value: FormFieldType; label: string }> = [
  { value: 'short_text', label: 'Short Text' },
  { value: 'long_text', label: 'Long Text' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'number', label: 'Number' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'radio', label: 'Radio Buttons' },
  { value: 'checkbox', label: 'Checkboxes' },
  { value: 'date', label: 'Date' },
  { value: 'file', label: 'File Upload (Bonus)' },
];

const QUICK_PRESETS: Array<Omit<FormField, 'id'> & { idPrefix: string }> = [
  { idPrefix: 'college', label: 'College / University', type: 'short_text', required: false, placeholder: 'Enter college name' },
  { idPrefix: 'course', label: 'Course / Branch', type: 'short_text', required: false, placeholder: 'e.g. B.Tech CSE' },
  { idPrefix: 'year', label: 'Year of Study', type: 'dropdown', required: false, options: ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Graduate'] },
  { idPrefix: 'company', label: 'Company', type: 'short_text', required: false, placeholder: 'Current organization' },
  { idPrefix: 'designation', label: 'Designation', type: 'short_text', required: false, placeholder: 'Role / Job title' },
  { idPrefix: 'age', label: 'Age', type: 'number', required: false, validation: { min: 10, max: 100 } },
  { idPrefix: 'gender', label: 'Gender', type: 'radio', required: false, options: ['Female', 'Male', 'Non-binary', 'Prefer not to say'] },
  { idPrefix: 'address', label: 'Address', type: 'long_text', required: false, placeholder: 'Full postal address' },
  { idPrefix: 'resume', label: 'Resume / ID Proof', type: 'file', required: false },
];

export function FormBuilder({ initialSchema, onSave }: FormBuilderProps) {
  const [fields, setFields] = useState<FormField[]>(initialSchema);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const moveField = (index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= fields.length) return;
    setFields((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const addCustomField = (type: FormFieldType = 'short_text') => {
    const needsOptions = type === 'dropdown' || type === 'radio' || type === 'checkbox';
    const newField: FormField = {
      id: `field_${Date.now()}`,
      label: 'New Question',
      type,
      required: false,
      placeholder: '',
      options: needsOptions ? ['Option 1', 'Option 2'] : undefined,
    };
    setFields((prev) => [...prev, newField]);
  };

  const addPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    const newField: FormField = {
      id: `${preset.idPrefix}_${Date.now().toString().slice(-4)}`,
      label: preset.label,
      type: preset.type,
      required: preset.required,
      placeholder: preset.placeholder,
      options: preset.options ? [...preset.options] : undefined,
      validation: preset.validation ? { ...preset.validation } : undefined,
    };
    setFields((prev) => [...prev, newField]);
  };

  const updateField = (id: string, patch: Partial<FormField>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await onSave(fields);
      setMessage('Registration form saved!');
      setTimeout(() => setMessage(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Dynamic Registration Form Builder</h2>
          <p className="text-xs text-slate-500">
            Configure participant questions, options, mandatory flags, and validation rules.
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
            {saving ? 'Saving...' : 'Save Form'}
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Quick-Add Common Participant Fields
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.idPrefix}
              type="button"
              onClick={() => addPreset(preset)}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              <Plus className="h-3 w-3" /> {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {fields.map((field, index) => {
          const hasOptions =
            field.type === 'dropdown' || field.type === 'radio' || field.type === 'checkbox';
          const supportsLength = field.type === 'short_text' || field.type === 'long_text';
          const isNumber = field.type === 'number';

          return (
            <div
              key={field.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                  Field #{index + 1}
                </span>

                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={field.required}
                      onChange={(e) => updateField(field.id, { required: e.target.checked })}
                      className="h-4 w-4 rounded accent-indigo-600"
                    />
                    Mandatory
                  </label>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveField(index, -1)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === fields.length - 1}
                    onClick={() => moveField(index, 1)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={fields.length <= 1}
                    onClick={() => setFields((prev) => prev.filter((f) => f.id !== field.id))}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Field Label</label>
                  <input
                    type="text"
                    value={field.label}
                    onChange={(e) => updateField(field.id, { label: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Field Type</label>
                  <select
                    value={field.type}
                    onChange={(e) => {
                      const nextType = e.target.value as FormFieldType;
                      const needsOpts =
                        nextType === 'dropdown' ||
                        nextType === 'radio' ||
                        nextType === 'checkbox';
                      updateField(field.id, {
                        type: nextType,
                        options: needsOpts
                          ? field.options?.length
                            ? field.options
                            : ['Option 1', 'Option 2']
                          : undefined,
                      });
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    {FIELD_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Placeholder / Hint</label>
                  <input
                    type="text"
                    value={field.placeholder || ''}
                    onChange={(e) => updateField(field.id, { placeholder: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {hasOptions && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Options</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateField(field.id, {
                          options: [
                            ...(field.options || []),
                            `Option ${(field.options?.length || 0) + 1}`,
                          ],
                        })
                      }
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      + Add Option
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(field.options || []).map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-1">
                        <input
                          value={opt}
                          onChange={(e) =>
                            updateField(field.id, {
                              options: (field.options || []).map((o, i) =>
                                i === optIdx ? e.target.value : o
                              ),
                            })
                          }
                          className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        {(field.options?.length || 0) > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateField(field.id, {
                                options: (field.options || []).filter((_, i) => i !== optIdx),
                              })
                            }
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(supportsLength || isNumber) && (
                <div className="mt-3 flex flex-wrap items-center gap-4 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-600">Validation Rules (Optional):</span>
                  {supportsLength && (
                    <>
                      <label className="flex items-center gap-1.5">
                        Min length:
                        <input
                          type="number"
                          min={0}
                          value={field.validation?.minLength ?? ''}
                          onChange={(e) =>
                            updateField(field.id, {
                              validation: {
                                ...field.validation,
                                minLength: e.target.value ? Number(e.target.value) : undefined,
                              },
                            })
                          }
                          className="w-16 rounded border border-slate-300 bg-white px-2 py-0.5"
                        />
                      </label>
                      <label className="flex items-center gap-1.5">
                        Max length:
                        <input
                          type="number"
                          min={1}
                          value={field.validation?.maxLength ?? ''}
                          onChange={(e) =>
                            updateField(field.id, {
                              validation: {
                                ...field.validation,
                                maxLength: e.target.value ? Number(e.target.value) : undefined,
                              },
                            })
                          }
                          className="w-16 rounded border border-slate-300 bg-white px-2 py-0.5"
                        />
                      </label>
                    </>
                  )}
                  {isNumber && (
                    <>
                      <label className="flex items-center gap-1.5">
                        Min value:
                        <input
                          type="number"
                          value={field.validation?.min ?? ''}
                          onChange={(e) =>
                            updateField(field.id, {
                              validation: {
                                ...field.validation,
                                min: e.target.value !== '' ? Number(e.target.value) : undefined,
                              },
                            })
                          }
                          className="w-20 rounded border border-slate-300 bg-white px-2 py-0.5"
                        />
                      </label>
                      <label className="flex items-center gap-1.5">
                        Max value:
                        <input
                          type="number"
                          value={field.validation?.max ?? ''}
                          onChange={(e) =>
                            updateField(field.id, {
                              validation: {
                                ...field.validation,
                                max: e.target.value !== '' ? Number(e.target.value) : undefined,
                              },
                            })
                          }
                          className="w-20 rounded border border-slate-300 bg-white px-2 py-0.5"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => addCustomField('short_text')}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 py-3.5 text-sm font-semibold text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50/40 hover:text-indigo-700"
      >
        <Plus className="h-4 w-4" /> Add Custom Field
      </button>
    </div>
  );
}
