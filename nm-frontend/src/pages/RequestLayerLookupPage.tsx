/// <reference types="vite/client" />
import axios from 'axios';
import { FormEvent, useEffect, useRef, useState } from 'react';

type User = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
};
type Duty = { action: string; role: string; users: User[] };
type Item = { id: string; status: string | null; actions: Duty[] };
type Assessment = Item & {
  requestNumber: string;
  assetName: string | null;
  layers: (Item & { type: string | null })[];
};
type Result = { requests: Assessment[]; take: number; hasMore: boolean };
const fields = {
  requestNumber: 'Request number',
  assetName: 'Asset name',
  layerId: 'Layer ID',
  requestId: 'Request ID',
};
type Field = keyof typeof fields;
const endpoint =
  (import.meta.env.VITE_SAMPA_API_BASE_URL || '/sampa/api/v1').replace(
    /\/$/,
    '',
  ) + '/admin-tasks/request-layer-lookup';

function Duties({ actions }: { actions: Duty[] }) {
  if (!actions.length)
    return (
      <p className="text-sm text-slate-500">
        No configured action at this state.
      </p>
    );
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-slate-500">
          <tr>
            {['Available action', 'Role', 'Who can act'].map((label) => (
              <th className="py-2 pr-4 font-medium" key={label}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {actions.map((duty) => (
            <tr key={duty.action + '/' + duty.role} className="border-t">
              <td className="py-2 pr-4">{duty.action}</td>
              <td className="pr-4">{duty.role}</td>
              <td>
                {duty.users.length
                  ? duty.users.map((user) => (
                      <div key={user.id}>
                        {[user.firstName, user.lastName]
                          .filter(Boolean)
                          .join(' ') ||
                          user.username ||
                          user.id}
                        {user.username && (user.firstName || user.lastName) && (
                          <span className="text-slate-500">
                            {' '}
                            ({user.username})
                          </span>
                        )}
                      </div>
                    ))
                  : 'No eligible user assigned'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RequestLayerLookupPage() {
  const [field, setField] = useState<Field>('requestNumber');
  const [value, setValue] = useState('');
  const [query, setQuery] = useState<{
    field: Field;
    value: string;
    skip: number;
  }>();
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);

  async function search(criteria: NonNullable<typeof query>) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setQuery(criteria);
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      const { data } = await axios.get<{ data: Result }>(endpoint, {
        params: { [criteria.field]: criteria.value, skip: criteria.skip },
        withCredentials: true,
        signal: controller.signal,
      });
      if (!Array.isArray(data?.data?.requests))
        throw new Error('Invalid Sampa API response');
      if (!controller.signal.aborted) setResult(data.data);
    } catch (e) {
      if (!controller.signal.aborted) {
        const status = axios.isAxiosError(e) && e.response?.status;
        setError(
          status === 401 || status === 403
            ? 'Sign in with an administrator account to view assignments.'
            : status === 400
              ? 'Check the search value. Request and layer IDs must be UUIDs.'
              : 'Could not load assessment requests.',
        );
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (value.trim()) void search({ field, value: value.trim(), skip: 0 });
  }

  return (
    <section className="mx-auto max-w-6xl space-y-5 p-6 lg:p-8">
      <h1 className="text-2xl font-semibold">Request and layer lookup</h1>
      <form
        onSubmit={submit}
        className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4"
      >
        <label className="grid gap-1 text-sm">
          Search by
          <select
            className="rounded border p-2"
            value={field}
            onChange={(e) => setField(e.target.value as Field)}
          >
            {Object.entries(fields).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="grid grow gap-1 text-sm">
          {fields[field]}
          <input
            className="rounded border p-2"
            required
            maxLength={200}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <button
          className="rounded bg-emerald-800 px-4 py-2 text-white"
          disabled={!value.trim()}
        >
          Search
        </button>
      </form>
      <div role="status">
        {busy
          ? 'Searching…'
          : error ||
            (result?.requests.length === 0 ? 'No matching requests.' : '')}
      </div>
      {result?.requests.map((r) => (
        <article
          key={r.id}
          className="space-y-3 rounded-xl border bg-white p-5"
        >
          <h2 className="text-lg font-semibold">
            Request {r.requestNumber} · {r.assetName || 'Unnamed asset'}
          </h2>
          <p className="text-sm">
            {r.id} · Status: {r.status || 'Unknown'}
          </p>
          <Duties actions={r.actions} />
          {r.layers.map((l) => (
            <section key={l.id} className="border-t pt-3">
              <h3 className="font-semibold">{l.type || 'Assessment layer'}</h3>
              <p className="text-sm">
                {l.id} · Status: {l.status || 'Unknown'}
              </p>
              <Duties actions={l.actions} />
            </section>
          ))}
          {!r.layers.length && <p>No assessment layers.</p>}
        </article>
      ))}
      {result && query && (query.skip > 0 || result.hasMore) && (
        <nav aria-label="Request results" className="flex gap-4">
          <button
            disabled={!query.skip}
            onClick={() =>
              search({ ...query, skip: Math.max(0, query.skip - result.take) })
            }
          >
            Previous
          </button>
          <button
            disabled={!result.hasMore}
            onClick={() => search({ ...query, skip: query.skip + result.take })}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
