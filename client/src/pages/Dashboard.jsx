import { Link } from 'react-router';
import { api, date, money } from '../api';
import { useApi } from '../useApi';
import { Badge, Empty, Loading } from '../components/ui';

export default function Dashboard() {
  const { data, error, reload, setData } = useApi(() => api.get('/dashboard'));
  if (!data) return <Loading error={error} />;

  const completeTask = async (id) => {
    // remove it from the list right away, then refresh the numbers from the server
    setData({ ...data, upcoming_tasks: data.upcoming_tasks.filter((t) => t.id !== id) });
    await api.patch(`/tasks/${id}`, { done: true });
    reload();
  };
  const stage = (s) => data.pipeline.find((p) => p.status === s) || { count: 0, budget: 0 };

  return (
    <>
      <header className="page-head"><h1>Dashboard</h1></header>
      <section className="kpis" aria-label="Key numbers">
        <div className="kpi"><span>Clients</span><strong>{data.clients}</strong></div>
        <div className="kpi"><span>Active projects</span><strong>{data.active_projects}</strong></div>
        <div className="kpi"><span>Open tasks</span><strong>{data.open_tasks}</strong></div>
        <div className="kpi"><span>Paid this year</span><strong>{money(data.paid_this_year)}</strong></div>
        <div className="kpi"><span>Outstanding</span><strong>{money(data.outstanding)}</strong></div>
        <div className={`kpi ${Number(data.overdue) > 0 ? 'alert' : ''}`}><span>Overdue</span><strong>{money(data.overdue)}</strong></div>
      </section>

      <div className="grid-2 top">
        <section className="card">
          <h2>Upcoming tasks</h2>
          {data.upcoming_tasks.length === 0 ? (
            <Empty>No open tasks. 🎉</Empty>
          ) : (
            <ul className="list">
              {data.upcoming_tasks.map((t) => (
                <li key={t.id}>
                  <label className="check">
                    <input type="checkbox" onChange={() => completeTask(t.id)} aria-label={`Complete ${t.title}`} />
                    <span>
                      {t.title}
                      <small className="muted"> · <Link to={`/projects/${t.project_id}`}>{t.project_name}</Link></small>
                    </span>
                  </label>
                  <span className={t.due_date && t.due_date.slice(0, 10) < new Date().toISOString().slice(0, 10) ? 'late' : 'muted'}>
                    {date(t.due_date)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>Overdue invoices</h2>
          {data.overdue_invoices.length === 0 ? (
            <Empty>Nothing overdue.</Empty>
          ) : (
            <ul className="list">
              {data.overdue_invoices.map((i) => (
                <li key={i.id}>
                  <Link to={`/invoices/${i.id}`}>{i.number} · {i.client_name}</Link>
                  <span><span className="late">{date(i.due_date)}</span> <strong>{money(i.total)}</strong></span>
                </li>
              ))}
            </ul>
          )}
          <h2>Pipeline</h2>
          <ul className="pipeline">
            {['lead', 'active', 'on_hold', 'done'].map((s) => (
              <li key={s}>
                <Link to={`/projects?status=${s}`}><Badge status={s} /></Link>
                <span>{stage(s).count} {stage(s).count === 1 ? "project" : "projects"}</span>
                <span className="muted">{money(stage(s).budget)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
