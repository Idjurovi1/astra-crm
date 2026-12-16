import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { Errors, Field } from '../components/ui';

export function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', company: '', email: '', password: '' });
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const update = (f) => (e) => setForm({ ...form, [f]: e.target.value });

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    try {
      if (isRegister) await register(form);
      else await login(form.email, form.password);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setErrors(err.errors || [err.message]);
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-card">
        <div className="logo dark"><span aria-hidden="true">✦</span> Astra CRM</div>
        <h1>{isRegister ? 'Create your account' : 'Log in'}</h1>
        <form className="form" onSubmit={submit}>
          {isRegister && (
            <>
              <Field label="Your name"><input required autoComplete="name" value={form.name} onChange={update('name')} /></Field>
              <Field label="Company"><input autoComplete="organization" value={form.company} onChange={update('company')} /></Field>
            </>
          )}
          <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={update('email')} /></Field>
          <Field label="Password" hint={isRegister ? 'At least 8 characters' : undefined}>
            <input type="password" required autoComplete={isRegister ? 'new-password' : 'current-password'} value={form.password} onChange={update('password')} />
          </Field>
          <Errors errors={errors} />
          <button className="btn wide" disabled={busy}>{isRegister ? 'Sign up' : 'Log in'}</button>
        </form>
        <p className="muted">
          {isRegister ? (
            <>Already have an account? <Link to="/login">Log in</Link></>
          ) : (
            <>New here? <Link to="/register">Create an account</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
