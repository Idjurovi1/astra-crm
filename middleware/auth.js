// Only logged-in users may continue; req.userId is then available to the routes
function requireAuth(req, res, next) {
  if (req.session.userId) {
    req.userId = req.session.userId;
    return next();
  }
  res.status(401).json({ error: 'Authentication required' });
}

module.exports = { requireAuth };
