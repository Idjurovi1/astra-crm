import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';

const LINKS = [
  ['/', 'Dashboard'],
  ['/clients', 'Clients'],
  ['/projects', 'Projects'],
  ['/invoices', 'Invoices'],
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="logo">
          <span aria-hidden="true">✦</span> Astra CRM
        </div>
        <nav aria-label="Main">
          {LINKS.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/'}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <strong>{user.name}</strong>
          <span className="muted">{user.company || user.email}</span>
          <button
            type="button"
            className="link"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            Log out
          </button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
