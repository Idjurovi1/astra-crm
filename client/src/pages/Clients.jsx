import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, money } from '../api';
import { useApi } from '../useApi';
import ClientForm from '../components/ClientForm';
import { Empty, Loading } from '../components/ui';

export default function Clients() {
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const { data, error } = useApi(() => api.get('/clients', { q }), [q]);

  return (
    <>
      <header className="page-head">
        <h1>Clients</h1>
        <button className="btn" onClick={() => setAdding(true)} disabled={adding}>New client</button>
      </header>
      {adding && (
        <ClientForm
          submitLabel="Create client"
          onCancel={() => setAdding(false)}
          onSubmit={async (body) => navigate(`/clients/${(await api.post('/clients', body)).id}`)}
        />
      )}
      <input className="search" type="search" placeholder="Search by name, contact or email" aria-label="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
      {!data ? (
        <Loading error={error} />
      ) : data.length === 0 ? (
        <Empty>{q ? 'No clients match your search.' : 'No clients yet. Add your first one.'}</Empty>
      ) : (
        <table className="table">
          <thead>
            <tr><th>Client</th><th>Contact</th><th>Email</th><th className="num">Open projects</th><th className="num">Outstanding</th></tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/clients/${c.id}`}>{c.name}</Link></td>
                <td>{c.contact || '—'}</td>
                <td>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</td>
                <td className="num">{c.open_projects}</td>
                <td className="num">{Number(c.outstanding) > 0 ? money(c.outstanding) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
