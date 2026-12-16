import { useState } from 'react';
import { Errors, Field, STATUS_LABELS } from './ui';

export default function ProjectForm({ initial = {}, clients, onSubmit, onCancel, submitLabel = 'Save' }) {
  const [form, setForm] = useState({
    client_id: initial.client_id ?? clients?.[0]?.id ?? '',
    name: initial.name ?? '',
    status: initial.status ?? 'lead',
    budget: initial.budget ?? '',
    due_date: initial.due_date?.slice(0, 10) ?? '',
  });
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const update = (f) => (e) => setForm({ ...form, [f]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit({ ...form, client_id: Number(form.client_id) });
    } catch (err) {
      setErrors(err.errors || [err.message]);
      setBusy(false);
    }
  };

  return (
    <form className="card form" onSubmit={submit}>
      <div className="grid-2">
        <Field label="Project name *"><input required value={form.name} onChange={update('name')} /></Field>
        {clients && (
          <Field label="Client *">
            <select required value={form.client_id} onChange={update('client_id')}>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Status">
          <select value={form.status} onChange={update('status')}>
            {['lead', 'active', 'on_hold', 'done'].map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </Field>
        <Field label="Budget (€)"><input type="number" min="0" step="0.01" value={form.budget} onChange={update('budget')} /></Field>
        <Field label="Due date"><input type="date" value={form.due_date} onChange={update('due_date')} /></Field>
      </div>
      <Errors errors={errors} />
      <div className="row-end">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}
        <button className="btn" disabled={busy}>{submitLabel}</button>
      </div>
    </form>
  );
}
