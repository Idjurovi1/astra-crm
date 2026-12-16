import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, date, money } from '../api';
import { useApi } from '../useApi';
import { useAuth } from '../context/AuthContext';
import { Badge, Errors, Loading } from '../components/ui';

export default function InvoiceDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: invoice, error, setData } = useApi(() => api.get(`/invoices/${id}`), [id]);
  const [errors, setErrors] = useState([]);

  if (!invoice) return <Loading error={error} />;

  const setStatus = async (status) => {
    try {
      setData(await api.put(`/invoices/${id}`, { status }));
      setErrors([]);
    } catch (err) {
      setErrors(err.errors);
    }
  };
  const remove = async () => {
    if (!window.confirm(`Delete draft ${invoice.number}?`)) return;
    await api.del(`/invoices/${id}`);
    navigate('/invoices');
  };

  return (
    <>
      <div className="no-print">
        <Link to="/invoices" className="muted">← Invoices</Link>
        <header className="page-head">
          <h1>Invoice {invoice.number} <Badge status={invoice.overdue ? 'overdue' : invoice.status} /></h1>
          <div className="row-end">
            {invoice.status === 'draft' && (
              <>
                <button className="btn danger ghost" onClick={remove}>Delete draft</button>
                <button className="btn" onClick={() => setStatus('sent')}>Mark as sent</button>
              </>
            )}
            {invoice.status === 'sent' && (
              <>
                <button className="btn ghost" onClick={() => setStatus('draft')}>Back to draft</button>
                <button className="btn" onClick={() => setStatus('paid')}>Mark as paid</button>
              </>
            )}
            <button className="btn ghost" onClick={() => window.print()}>Print / PDF</button>
          </div>
        </header>
        <Errors errors={errors} />
      </div>

      <article className="card invoice">
        <div className="invoice-head">
          <div>
            <h2>{user.company || user.name}</h2>
            <p className="muted">{user.email}</p>
          </div>
          <div className="right">
            <h2>INVOICE {invoice.number}</h2>
            <p>Issued {date(invoice.issue_date)}<br />Due {date(invoice.due_date)}</p>
            {invoice.paid_at && <p className="paid">Paid {date(invoice.paid_at)}</p>}
          </div>
        </div>
        <p><span className="muted">Bill to</span><br /><strong>{invoice.client_name}</strong></p>
        <table className="table">
          <thead><tr><th>Description</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {invoice.items.map((it) => (
              <tr key={it.id}>
                <td>{it.description}</td>
                <td className="num">{Number(it.quantity)}</td>
                <td className="num">{money(it.unit_price)}</td>
                <td className="num">{money(it.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan="3">Total</td><td className="num"><strong>{money(invoice.total)}</strong></td></tr></tfoot>
        </table>
      </article>
    </>
  );
}
