import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, date, money } from '../api';
import { useApi } from '../useApi';
import ClientForm from '../components/ClientForm';
import ProjectForm from '../components/ProjectForm';
import { Badge, Empty, Loading } from '../components/ui';

export default function ClientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: client, error, reload } = useApi(() => api.get(`/clients/${id}`), [id]);
  const [editing, setEditing] = useState(false);
  const [addingProject, setAddingProject] = useState(false);

  if (!client) return <Loading error={error} />;

  const remove = async () => {
    if (!window.confirm(`Delete ${client.name} with all its projects and invoices?`)) return;
    await api.del(`/clients/${id}`);
    navigate('/clients');
  };

  return (
    <>
      <Link to="/clients" className="muted">← Clients</Link>
      <header className="page-head">
        <h1>{client.name}</h1>
        <div className="row-end">
          <button className="btn ghost" onClick={() => setEditing(true)} disabled={editing}>Edit</button>
          <Link className="btn" to={`/invoices/new?client=${client.id}`}>New invoice</Link>
        </div>
      </header>

      {editing ? (
        <ClientForm
          initial={client}
          onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            await api.put(`/clients/${id}`, body);
            setEditing(false);
            reload();
          }}
        />
      ) : (
        <section className="card details">
          <dl>
            <dt>Contact</dt><dd>{client.contact || '—'}</dd>
            <dt>Email</dt><dd>{client.email ? <a href={`mailto:${client.email}`}>{client.email}</a> : '—'}</dd>
            <dt>Phone</dt><dd>{client.phone ? <a href={`tel:${client.phone}`}>{client.phone}</a> : '—'}</dd>
            <dt>Client since</dt><dd>{date(client.created_at)}</dd>
          </dl>
          {client.notes && <p className="notes">{client.notes}</p>}
        </section>
      )}

      <section>
        <div className="section-head">
          <h2>Projects</h2>
          <button className="btn small" onClick={() => setAddingProject(true)} disabled={addingProject}>Add project</button>
        </div>
        {addingProject && (
          <ProjectForm
            initial={{ client_id: client.id }}
            submitLabel="Create project"
            onCancel={() => setAddingProject(false)}
            onSubmit={async (body) => navigate(`/projects/${(await api.post('/projects', { ...body, client_id: client.id })).id}`)}
          />
        )}
        {client.projects.length === 0 ? (
          <Empty>No projects yet.</Empty>
        ) : (
          <table className="table">
            <thead><tr><th>Project</th><th>Status</th><th>Due</th><th className="num">Budget</th></tr></thead>
            <tbody>
              {client.projects.map((p) => (
                <tr key={p.id}>
                  <td><Link to={`/projects/${p.id}`}>{p.name}</Link></td>
                  <td><Badge status={p.status} /></td>
                  <td>{date(p.due_date)}</td>
                  <td className="num">{p.budget ? money(p.budget) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2>Invoices</h2>
        {client.invoices.length === 0 ? (
          <Empty>No invoices yet.</Empty>
        ) : (
          <table className="table">
            <thead><tr><th>Number</th><th>Issued</th><th>Due</th><th>Status</th><th className="num">Total</th></tr></thead>
            <tbody>
              {client.invoices.map((i) => (
                <tr key={i.id}>
                  <td><Link to={`/invoices/${i.id}`}>{i.number}</Link></td>
                  <td>{date(i.issue_date)}</td>
                  <td>{date(i.due_date)}</td>
                  <td><Badge status={i.status} /></td>
                  <td className="num">{money(i.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <button className="btn danger ghost" onClick={remove}>Delete client</button>
    </>
  );
}
