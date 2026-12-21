const path = require('path');
const express = require('express');
const { createProjectsRouter } = require('./routes/projects');

const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend');

function createApp(repo, { serveFrontend = process.env.SERVE_FRONTEND !== 'false' } = {}) {
  const app = express();
  app.use(express.json());

  app.use('/api/projects', createProjectsRouter(repo));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Route not found' }));

  if (serveFrontend) {
    app.use(express.static(FRONTEND_DIR, { index: false }));
    app.get('/', (req, res) => res.redirect('/projects'));
    app.get('/projects', (req, res) => res.sendFile(path.join(FRONTEND_DIR, 'index.html')));
  } else {
    app.get('/', (req, res) => res.json({
      message: 'Project Deadline Tracker API',
      endpoints: { projects: '/api/projects' },
    }));
    app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
  }

  // Malformed JSON and any other error -> clean JSON response
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON in request body', errors: ['Invalid JSON in request body'] });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };
