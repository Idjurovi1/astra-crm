import { Link, useSearchParams } from 'react-router';
import { api, date, money } from '../api';
import { useApi } from '../useApi';
import { Badge, Empty, Loading, STATUS_LABELS } from '../components/ui';

const FILTERS = ['', 'draft', 'sent', 'overdue', 'paid'];

export default function Invoices() {
  const [params, setParams] = useSearchParams();
  const filter = params.get('filter') || '';
  const query = filter === 'overdue' ? { overdue: 'true' } : { status: filter };
  const { data, error } = useApi(() => api.get('/invoices', query), [filter]);
  const total = data?.reduce((sum, i) => sum + Number(i.total), 0) || 0;

  return (
    <>
      <header className="page-head">
        <h1>Invoices</h1>
        <Link className="btn" to="/invoices/new">New invoice</Link>
      </header>
      <div className="tabs" role="group" aria-label="Filter invoices">
        {FILTERS.map((f) => (
          <button key={f || 'all'} className={filter === f ? 'tab active' : 'tab'} onClick={() => setParams(f ? { filter: f } : {})}>
            {f ? STATUS_LABELS[f] : 'All'}
          </button>
        ))}
      </div>
      {!data ? (
        <Loading error={error} />
      ) : data.length === 0 ? (
        <Empty>No invoices here.</Empty>
      ) : (
        <table className="table">
          <thead><tr><th>Number</th><th>Client</th><th>Issued</th><th>Due</th><th>Status</th><th className="num">Total</th></tr></thead>
          <tbody>
            {data.map((i) => (
              <tr key={i.id}>
                <td><Link to={`/invoices/${i.id}`}>{i.number}</Link></td>
                <td>{i.client_name}</td>
                <td>{date(i.issue_date)}</td>
                <td className={i.overdue ? 'late' : ''}>{date(i.due_date)}</td>
                <td><Badge status={i.overdue ? 'overdue' : i.status} /></td>
                <td className="num">{money(i.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan="5">{data.length} invoices</td><td className="num"><strong>{money(total)}</strong></td></tr></tfoot>
        </table>
      )}
    </>
  );
}
