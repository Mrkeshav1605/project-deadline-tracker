const { createDb } = require('./db');
const { createProjectRepository } = require('./projectRepository');
const { createApp } = require('./app');
const seedData = require('./seedData');

const PORT = process.env.PORT || 5000;

const db = createDb();
const repo = createProjectRepository(db);

if (repo.seedIfEmpty(seedData)) {
  console.log(`Seeded database with ${seedData.length} projects`);
}

createApp(repo).listen(PORT, () => {
  console.log(`Project Deadline Tracker running at http://localhost:${PORT}/projects`);
});
