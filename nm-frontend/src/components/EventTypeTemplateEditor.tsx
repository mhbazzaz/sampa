import { useId, useRef, useState, type FormEvent } from 'react';

import { api } from '@/services/api';
import type { EventType } from '@/types';
import { extractSubjectDefault, extractTemplateField } from '@/utils/format';

interface Props {
  eventType: EventType;
  onClose: () => void;
  onSave: (eventType: EventType) => void;
}

const fieldClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

function variableNames(source: string): string[] {
  try {
    return Object.keys(JSON.parse(source)?.properties ?? {});
  } catch {
    return [];
  }
}

export function EventTypeTemplateEditor({ eventType, onClose, onSave }: Props) {
  const titleId = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [subject, setSubject] = useState(
    extractSubjectDefault(eventType.dataSchema) ?? '',
  );
  const [html, setHtml] = useState(
    extractTemplateField(eventType.dataSchema) ?? '',
  );
  const [variables, setVariables] = useState(() => {
    const schema = JSON.parse(eventType.dataSchema);
    return JSON.stringify(
      schema.properties.Template_Data ?? { type: 'object', properties: {} },
      null,
      2,
    );
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function insertVariable(name: string) {
    if (!name || !bodyRef.current) return;
    const { selectionStart, selectionEnd } = bodyRef.current;
    const token = `{{${name}}}`;
    setHtml(html.slice(0, selectionStart) + token + html.slice(selectionEnd));
    requestAnimationFrame(() => {
      bodyRef.current?.focus();
      const position = selectionStart + token.length;
      bodyRef.current?.setSelectionRange(position, position);
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError(null);

    try {
      const schema = JSON.parse(eventType.dataSchema);
      const email = schema.properties.Email.properties;
      const variableSchema = JSON.parse(variables);

      if (
        !variableSchema ||
        typeof variableSchema !== 'object' ||
        Array.isArray(variableSchema)
      ) {
        throw new Error('Template variables must be a JSON Schema object.');
      }
      if (!html.trim()) {
        throw new Error('Email template HTML is required.');
      }

      if (subject !== (extractSubjectDefault(eventType.dataSchema) ?? '')) {
        if (subject.trim()) {
          email.Subject = {
            type: 'string',
            ...email.Subject,
            default: subject,
          };
        } else if (email.Subject) {
          delete email.Subject.default;
        }
      }
      if (email.Template.const !== undefined) {
        email.Template.const = html;
        if (email.Template.default !== undefined) email.Template.default = html;
      } else {
        email.Template.default = html;
      }
      if (
        schema.properties.Template_Data !== undefined ||
        variables !==
          JSON.stringify({ type: 'object', properties: {} }, null, 2)
      ) {
        schema.properties.Template_Data = variableSchema;
      }

      setSaving(true);
      onSave(
        await api.updateEventType(
          eventType.id,
          JSON.stringify(schema),
          eventType._v,
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not save template.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={save}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !saving) onClose();
        }}
        className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-6 shadow-xl"
      >
        <h2 id={titleId} className="text-lg font-semibold text-slate-900">
          Edit template · {eventType.name}
        </h2>

        <fieldset disabled={saving} className="mt-5 space-y-4">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Default subject</span>
            <input
              autoFocus
              className={fieldClass}
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium">
              Insert a variable into the HTML
            </span>
            <select
              className={fieldClass}
              value=""
              onChange={(event) => insertVariable(event.target.value)}
            >
              <option value="">Select a template variable</option>
              {variableNames(variables).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium">Email template HTML</span>
            <textarea
              ref={bodyRef}
              required
              spellCheck={false}
              rows={12}
              className={`${fieldClass} font-mono`}
              value={html}
              onChange={(event) => setHtml(event.target.value)}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium">
              Template variables (JSON Schema)
            </span>
            <span className="block text-xs text-slate-500">
              Edit variable definitions in properties. If you rename one, update
              its required entry, HTML placeholders, and the payload sent by
              callers.
            </span>
            <textarea
              required
              spellCheck={false}
              rows={8}
              className={`${fieldClass} font-mono`}
              value={variables}
              onChange={(event) => setVariables(event.target.value)}
            />
          </label>
        </fieldset>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg border px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save template'}
          </button>
        </div>
      </form>
    </div>
  );
}
