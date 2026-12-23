const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const ProjectBudget = require('../models/ProjectBudget');
const Project = require('../models/Project');
const MeetingRate = require('../models/MeetingRate');
const { migrateLegacyBudgets } = require('../utils/legacyBudgetMigration');

let mongo;
const models = () => ({ ProjectBudget, Project, MeetingRate, connection: mongoose.connection });
const LATER = new Date(Date.now() + 60 * 60 * 1000); // cutoff after the test data

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();
});

test('requires a cutoff date', async () => {
  await expect(migrateLegacyBudgets(models(), {})).rejects.toThrow(/before/);
});

test('dry run reports conversions without writing', async () => {
  await ProjectBudget.create({ ownerUid: 'u1', project: 'Web', monthlyCap: 150 });
  const res = await migrateLegacyBudgets(models(), { apply: false, before: LATER });
  expect(res.changes).toEqual([expect.objectContaining({ project: 'Web', from: 150, to: 2, rate: 75 })]);
  expect((await ProjectBudget.findOne({ project: 'Web' })).monthlyCap).toBe(150);
});

test('budgets changed after the cutoff are already hours and are skipped', async () => {
  const cutoff = new Date(Date.now() - 60 * 1000);
  await ProjectBudget.create({ ownerUid: 'u1', project: 'New', monthlyCap: 5 }); // updatedAt = now
  const res = await migrateLegacyBudgets(models(), { apply: false, before: cutoff });
  expect(res.changes).toHaveLength(0);
});

test('apply converts using the owner rate, then refuses to run again', async () => {
  await MeetingRate.create({ ownerUid: 'u2', dept: 'default', level: 'default', region: 'default', hourlyRate: 50 });
  await ProjectBudget.create({ ownerUid: 'u2', project: 'App', monthlyCap: 1000 });
  await Project.create({ ownerUid: 'u2', code: 'APP', name: 'App', budget: 1000 });
  await ProjectBudget.create({ ownerUid: 'u3', project: 'Ops', monthlyCap: 0 });

  const first = await migrateLegacyBudgets(models(), { apply: true, before: LATER });
  expect(first.applied).toBe(true);
  expect(first.changes).toHaveLength(2); // zero budgets are left alone
  expect((await ProjectBudget.findOne({ project: 'App' })).monthlyCap).toBe(20);
  expect((await Project.findOne({ code: 'APP' })).budget).toBe(20);

  const second = await migrateLegacyBudgets(models(), { apply: true, before: LATER });
  expect(second.alreadyApplied).toBe(true);
  expect((await ProjectBudget.findOne({ project: 'App' })).monthlyCap).toBe(20);
});
