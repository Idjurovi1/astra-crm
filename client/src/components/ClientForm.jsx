import { useState } from 'react';
import { Errors, Field } from './ui';

const EMPTY = { name: '', contact: '', email: '', phone: '', notes: '' };

// Used for "New client" and "Edit client"
export default function ClientForm({ initial, onSubmit, onCancel, submitLabel = 'Save' }) {
  const [form, setForm] = useState({ ...EMPTY, ...Object.fromEntries(Object.entries(initial || {}).map(([k, v]) => [k, v ?? ''])) });
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const update = (f) => (e) => setForm({ ...form, [f]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { name, contact, email, phone, notes } = form;
      await onSubmit({ name, contact, email, phone, notes });
    } catch (err) {
      setErrors(err.errors || [err.message]);
      setBusy(false);
    }
  };

  return (
    <form className="card form" onSubmit={submit}>
      <div className="grid-2">
        <Field label="Client name *"><input required value={form.name} onChange={update('name')} /></Field>
        <Field label="Contact person"><input value={form.contact} onChange={update('contact')} /></Field>
        <Field label="Email"><input type="email" value={form.email} onChange={update('email')} /></Field>
        <Field label="Phone"><input type="tel" value={form.phone} onChange={update('phone')} /></Field>
      </div>
      <Field label="Notes"><textarea rows="3" value={form.notes} onChange={update('notes')} /></Field>
      <Errors errors={errors} />
      <div className="row-end">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}
        <button className="btn" disabled={busy}>{submitLabel}</button>
      </div>
    </form>
  );
}
