import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, date, money } from '../api';
import { useApi } from '../useApi';
import ProjectForm from '../components/ProjectForm';
import { Badge, Empty, Errors, Loading } from '../components/ui';

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: project, error, reload, setData } = useApi(() => api.get(`/projects/${id}`), [id]);
  const [editing, setEditing] = useState(false);
  const [task, setTask] = useState({ title: '', due_date: '' });
  const [taskErrors, setTaskErrors] = useState([]);

  if (!project) return <Loading error={error} />;

  const addTask = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/projects/${id}/tasks`, task);
      setTask({ title: '', due_date: '' });
      setTaskErrors([]);
      reload();
    } catch (err) {
      setTaskErrors(err.errors);
    }
  };
  // Optimistic update: tick the box immediately, then sync with the server (and roll back on error)
  const toggle = async (t) => {
    setData({ ...project, tasks: project.tasks.map((x) => (x.id === t.id ? { ...x, done: !t.done } : x)) });
    try {
      await api.patch(`/tasks/${t.id}`, { done: !t.done });
    } catch (err) {
      setTaskErrors(err.errors || [err.message]);
    }
    reload();
  };
  const removeTask = async (t) => {
    await api.del(`/tasks/${t.id}`);
    reload();
  };
  const remove = async () => {
    if (!window.confirm(`Delete project "${project.name}" and its tasks?`)) return;
    await api.del(`/projects/${id}`);
    navigate('/projects');
  };

  const done = project.tasks.filter((t) => t.done).length;

  return (
    <>
      <Link to="/projects" className="muted">← Projects</Link>
      <header className="page-head">
        <div>
          <h1>{project.name}</h1>
          <p className="muted">
            <Link to={`/clients/${project.client_id}`}>{project.client_name}</Link> · <Badge status={project.status} />
            {project.due_date && <> · due {date(project.due_date)}</>}
            {project.budget && <> · budget {money(project.budget)}</>}
          </p>
        </div>
        <div className="row-end">
          <button className="btn ghost" onClick={() => setEditing(true)} disabled={editing}>Edit</button>
          <Link className="btn" to={`/invoices/new?client=${project.client_id}&project=${project.id}`}>Invoice this project</Link>
        </div>
      </header>

      {editing && (
        <ProjectForm
          initial={project}
          onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            const { client_id, ...rest } = body;
            await api.put(`/projects/${id}`, rest);
            setEditing(false);
            reload();
          }}
        />
      )}

      <section className="card">
        <div className="section-head">
          <h2>Tasks</h2>
          <span className="muted">{done}/{project.tasks.length} done</span>
        </div>
        <form className="inline-form" onSubmit={addTask}>
          <input aria-label="New task" placeholder="New task…" value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} />
          <input aria-label="Task due date" type="date" value={task.due_date} onChange={(e) => setTask({ ...task, due_date: e.target.value })} />
          <button className="btn small">Add</button>
        </form>
        <Errors errors={taskErrors} />
        {project.tasks.length === 0 ? (
          <Empty>No tasks yet.</Empty>
        ) : (
          <ul className="list">
            {project.tasks.map((t) => (
              <li key={t.id} className={t.done ? 'done' : ''}>
                <label className="check">
                  <input type="checkbox" checked={t.done} onChange={() => toggle(t)} aria-label={`Mark ${t.title} as ${t.done ? 'open' : 'done'}`} />
                  <span>{t.title}</span>
                </label>
                <span className="row-end">
                  <span className="muted">{date(t.due_date)}</span>
                  <button className="link" onClick={() => removeTask(t)} aria-label={`Delete ${t.title}`}>✕</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <button className="btn danger ghost" onClick={remove}>Delete project</button>
    </>
  );
}
