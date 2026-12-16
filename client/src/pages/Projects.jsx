import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api, date, money } from '../api';
import { useApi } from '../useApi';
import ProjectForm from '../components/ProjectForm';
import { Badge, Empty, Loading, STATUS_LABELS } from '../components/ui';

export default function Projects() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const { data, error } = useApi(() => api.get('/projects', { status }), [status]);
  const clients = useApi(() => api.get('/clients'));

  return (
    <>
      <header className="page-head">
        <h1>Projects</h1>
        <button className="btn" onClick={() => setAdding(true)} disabled={adding || !clients.data?.length}
          title={clients.data?.length ? undefined : 'Add a client first'}>
          New project
        </button>
      </header>
      {adding && clients.data && (
        <ProjectForm
          clients={clients.data}
          submitLabel="Create project"
          onCancel={() => setAdding(false)}
          onSubmit={async (body) => navigate(`/projects/${(await api.post('/projects', body)).id}`)}
        />
      )}
      <div className="tabs" role="group" aria-label="Filter by status">
        {['', 'lead', 'active', 'on_hold', 'done'].map((s) => (
          <button key={s || 'all'} className={status === s ? 'tab active' : 'tab'} onClick={() => setParams(s ? { status: s } : {})}>
            {s ? STATUS_LABELS[s] : 'All'}
          </button>
        ))}
      </div>
      {!data ? (
        <Loading error={error} />
      ) : data.length === 0 ? (
        <Empty>No projects here yet.</Empty>
      ) : (
        <table className="table">
          <thead><tr><th>Project</th><th>Client</th><th>Status</th><th>Tasks</th><th>Due</th><th className="num">Budget</th></tr></thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.id}>
                <td><Link to={`/projects/${p.id}`}>{p.name}</Link></td>
                <td><Link to={`/clients/${p.client_id}`} className="muted">{p.client_name}</Link></td>
                <td><Badge status={p.status} /></td>
                <td>
                  {p.task_count ? (
                    <span className="progress" title={`${p.tasks_done} of ${p.task_count} done`}>
                      <span style={{ width: `${(p.tasks_done / p.task_count) * 100}%` }} />
                    </span>
                  ) : '—'}{' '}
                  <small className="muted">{p.task_count ? `${p.tasks_done}/${p.task_count}` : ''}</small>
                </td>
                <td>{date(p.due_date)}</td>
                <td className="num">{p.budget ? money(p.budget) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
