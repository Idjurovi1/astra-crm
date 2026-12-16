import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { addDays, api, money, today } from '../api';
import { useApi } from '../useApi';
import { Errors, Field, Loading } from '../components/ui';

const blankItem = () => ({ description: '', quantity: 1, unit_price: '' });

export default function InvoiceForm() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const clients = useApi(() => api.get('/clients'));
  const [form, setForm] = useState({
    client_id: params.get('client') || '',
    project_id: params.get('project') || '',
    issue_date: today(),
    due_date: addDays(15),
    number: '',
  });
  const [items, setItems] = useState([blankItem()]);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const projects = useApi(() => (form.client_id ? api.get('/projects', { client_id: form.client_id }) : Promise.resolve([])), [form.client_id]);

  if (!clients.data) return <Loading error={clients.error} />;
  if (clients.data.length === 0) {
    return <p>Add a <Link to="/clients">client</Link> before creating an invoice.</p>;
  }

  const update = (f) => (e) => setForm({ ...form, [f]: e.target.value, ...(f === 'client_id' ? { project_id: '' } : {}) });
  const updateItem = (n, f) => (e) => setItems(items.map((it, i) => (i === n ? { ...it, [f]: e.target.value } : it)));
  const total = items.reduce((sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const invoice = await api.post('/invoices', {
        ...form,
        client_id: Number(form.client_id),
        project_id: form.project_id ? Number(form.project_id) : null,
        number: form.number || undefined,
        items: items.map((it) => ({ ...it, quantity: Number(it.quantity), unit_price: Number(it.unit_price) })),
      });
      navigate(`/invoices/${invoice.id}`);
    } catch (err) {
      setErrors(err.errors || [err.message]);
      setBusy(false);
    }
  };

  return (
    <>
      <Link to="/invoices" className="muted">← Invoices</Link>
      <header className="page-head"><h1>New invoice</h1></header>
      <form className="card form" onSubmit={submit}>
        <div className="grid-2">
          <Field label="Client *">
            <select required value={form.client_id} onChange={update('client_id')}>
              <option value="">Choose a client…</option>
              {clients.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Project">
            <select value={form.project_id} onChange={update('project_id')} disabled={!projects.data?.length}>
              <option value="">No project</option>
              {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Issue date"><input type="date" required value={form.issue_date} onChange={update('issue_date')} /></Field>
          <Field label="Due date"><input type="date" required value={form.due_date} onChange={update('due_date')} /></Field>
          <Field label="Invoice number" hint="Leave empty to number automatically (e.g. 2027-001)">
            <input value={form.number} onChange={update('number')} />
          </Field>
        </div>

        <h2>Items</h2>
        <table className="table items">
          <thead><tr><th>Description</th><th>Qty</th><th>Unit price (€)</th><th className="num">Amount</th><th /></tr></thead>
          <tbody>
            {items.map((it, n) => (
              <tr key={n}>
                <td><input aria-label={`Item ${n + 1} description`} required value={it.description} onChange={updateItem(n, 'description')} /></td>
                <td><input aria-label={`Item ${n + 1} quantity`} type="number" min="0.01" step="0.01" required value={it.quantity} onChange={updateItem(n, 'quantity')} /></td>
                <td><input aria-label={`Item ${n + 1} unit price`} type="number" min="0" step="0.01" required value={it.unit_price} onChange={updateItem(n, 'unit_price')} /></td>
                <td className="num">{money((Number(it.quantity) || 0) * (Number(it.unit_price) || 0))}</td>
                <td>
                  {items.length > 1 && (
                    <button type="button" className="link" aria-label={`Remove item ${n + 1}`} onClick={() => setItems(items.filter((_, i) => i !== n))}>✕</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan="3"><button type="button" className="btn ghost small" onClick={() => setItems([...items, blankItem()])}>+ Add item</button></td>
              <td className="num"><strong>{money(total)}</strong></td>
              <td />
            </tr>
          </tfoot>
        </table>
        <Errors errors={errors} />
        <div className="row-end">
          <button className="btn" disabled={busy}>Create draft</button>
        </div>
      </form>
    </>
  );
}
