// Tiny validation helpers that collect every problem instead of stopping at the first one
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validator(body) {
  const errors = [];
  const has = (field) => body[field] !== undefined && body[field] !== null && body[field] !== '';
  return {
    errors,
    required(field, label = field) {
      if (!has(field) || (typeof body[field] === 'string' && !body[field].trim())) errors.push(`${label} is required`);
      return this;
    },
    string(field, max, label = field) {
      if (has(field) && (typeof body[field] !== 'string' || body[field].length > max)) {
        errors.push(`${label} must be text of at most ${max} characters`);
      }
      return this;
    },
    email(field, label = field) {
      if (has(field) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body[field])) errors.push(`${label} must be a valid email`);
      return this;
    },
    number(field, { min = 0, label = field } = {}) {
      if (has(field) && (isNaN(Number(body[field])) || Number(body[field]) < min)) {
        errors.push(`${label} must be a number >= ${min}`);
      }
      return this;
    },
    date(field, label = field) {
      if (has(field) && (!DATE_RE.test(body[field]) || isNaN(Date.parse(body[field])))) {
        errors.push(`${label} must be a date (YYYY-MM-DD)`);
      }
      return this;
    },
    oneOf(field, values, label = field) {
      if (has(field) && !values.includes(body[field])) errors.push(`${label} must be one of: ${values.join(', ')}`);
      return this;
    },
  };
}

// Empty strings from HTML forms are stored as NULL
const orNull = (value) => (value === undefined || value === '' ? null : value);

module.exports = { validator, orNull };
