/**
 * Data-access layer. All SQL lives here so routes stay thin.
 */
function createProjectRepository(db) {
  const insert = db.prepare(`
    INSERT INTO projects (title, status, deadline, budget, spentAmount)
    VALUES (@title, @status, @deadline, @budget, @spentAmount)
  `);
  const byId = db.prepare('SELECT * FROM projects WHERE id = ?');
  const count = db.prepare('SELECT COUNT(*) AS n FROM projects');
  const setStatus = db.prepare('UPDATE projects SET status = ? WHERE id = ?');
  const remove = db.prepare('DELETE FROM projects WHERE id = ?');

  // Nearest deadline first; projects with no deadline go last.
  const ORDER = 'ORDER BY deadline IS NULL, deadline ASC, id ASC';
  const listAll = db.prepare(`SELECT * FROM projects ${ORDER}`);
  const listByStatus = db.prepare(`SELECT * FROM projects WHERE status = ? ${ORDER}`);

  return {
    list(status) {
      return status ? listByStatus.all(status) : listAll.all();
    },
    getById(id) {
      return byId.get(id);
    },
    create(project) {
      const info = insert.run(project);
      return byId.get(info.lastInsertRowid);
    },
    updateStatus(id, status) {
      const info = setStatus.run(status, id);
      return info.changes === 0 ? null : byId.get(id);
    },
    delete(id) {
      const info = remove.run(id);
      return info.changes > 0;
    },
    seedIfEmpty(projects) {
      if (count.get().n > 0) return false;
      const seed = db.transaction((rows) => rows.forEach((r) => insert.run(r)));
      seed(projects);
      return true;
    },
  };
}

module.exports = { createProjectRepository };
