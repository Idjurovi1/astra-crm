const app = require('./app');
const initDatabase = require('./db/init');

const PORT = process.env.PORT || 3000;

initDatabase()
  .then(() => app.listen(PORT, () => console.log(`Astra CRM running on http://localhost:${PORT}`)))
  .catch((err) => {
    console.error('Database setup failed:', err);
    process.exit(1);
  });
