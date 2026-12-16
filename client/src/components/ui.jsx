// Small shared UI pieces
export const STATUS_LABELS = {
  lead: 'Lead',
  active: 'Active',
  on_hold: 'On hold',
  done: 'Done',
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
  overdue: 'Overdue',
};

export function Badge({ status }) {
  return <span className={`badge ${status}`}>{STATUS_LABELS[status] || status}</span>;
}

export function Errors({ errors }) {
  if (!errors?.length) return null;
  return (
    <ul className="errors" role="alert">
      {errors.map((e) => (
        <li key={e}>{e}</li>
      ))}
    </ul>
  );
}

export function Loading({ error }) {
  return error ? <p className="errors" role="alert">{error}</p> : <p className="muted">Loading…</p>;
}

export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}
