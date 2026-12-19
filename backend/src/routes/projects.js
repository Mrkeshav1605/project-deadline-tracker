const express = require('express');
const { validateNewProject, validateStatus } = require('../validation');

function badRequest(res, errors) {
  const list = Array.isArray(errors) ? errors : [errors];
  return res.status(400).json({ error: list.join('; '), errors: list });
}

function createProjectsRouter(repo) {
  const router = express.Router();

  // GET /api/projects?status=active
  router.get('/', (req, res) => {
    const { status } = req.query;
    if (status !== undefined && status !== '') {
      const statusError = typeof status === 'string' ? validateStatus(status) : 'status must be a single value';
      if (statusError) return badRequest(res, statusError);
    }
    res.json(repo.list(status || undefined));
  });

  // POST /api/projects
  router.post('/', (req, res) => {
    const { errors, value } = validateNewProject(req.body);
    if (errors.length > 0) return badRequest(res, errors);
    res.status(201).json(repo.create(value));
  });

  // PATCH /api/projects/:id/status
  router.patch('/:id/status', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return badRequest(res, 'Project id must be a positive integer');
    }

    const statusError = validateStatus(req.body && req.body.status);
    if (statusError) return badRequest(res, statusError);

    const updated = repo.updateStatus(id, req.body.status);
    if (!updated) return res.status(404).json({ error: `Project ${id} not found` });
    res.json(updated);
  });

  // DELETE /api/projects/:id
  router.delete('/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return badRequest(res, 'Project id must be a positive integer');
    }

    if (!repo.delete(id)) {
      return res.status(404).json({ error: `Project ${id} not found` });
    }
    res.status(204).send();
  });

  return router;
}

module.exports = { createProjectsRouter };
