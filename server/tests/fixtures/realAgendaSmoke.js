const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient } = require('mongodb');

async function main() {
  const memory = await MongoMemoryServer.create();
  let scheduler;
  let client;
  try {
    process.env.MONGODB_URI = memory.getUri();
    const flowPath = require.resolve('../../utils/emailCampaignFlow');
    let calledWith;
    require.cache[flowPath] = {
      id: flowPath,
      filename: flowPath,
      loaded: true,
      exports: { processCampaign: async id => { calledWith = id; } },
    };
    scheduler = require('../../scheduler');
    const agenda = await scheduler.getAgenda();
    for (const name of ['send email campaign', 'activate form draft', 'send analytics report']) {
      assert.equal(typeof agenda.definitions[name].fn, 'function', name);
    }
    assert.equal(scheduler.isAgendaReady(), true);
    await agenda.create('send email campaign', { campaignId: 'real-agenda-test' }).runJob();
    assert.equal(calledWith, 'real-agenda-test');
    const future = new Date(Date.now() + 3600000);
    await scheduler.scheduleCampaign('first', future);
    await scheduler.scheduleCampaign('second', future);
    client = new MongoClient(memory.getUri());
    await client.connect();
    const jobs = client.db().collection('agendaJobs');
    assert.equal(await jobs.countDocuments({ name: 'send email campaign', nextRunAt: future }), 2);
    await scheduler.cancelScheduledCampaign('first');
    assert.equal(await jobs.countDocuments({ name: 'send email campaign', 'data.campaignId': 'first' }), 0);
    assert.equal(await jobs.countDocuments({ name: 'send email campaign', 'data.campaignId': 'second' }), 1);

    // Each report has its own job, and the first email comes after one interval.
    const report = (id) => jobs.find({ name: 'send analytics report', 'data.reportId': id }).toArray();
    await scheduler.scheduleAnalyticsReport('daily-one', 'daily');
    await scheduler.scheduleAnalyticsReport('weekly-one', 'weekly');
    await scheduler.scheduleAnalyticsReport('weekly-one', 'weekly');
    const [daily, weekly] = [await report('daily-one'), await report('weekly-one')];
    assert.deepEqual([daily.length, weekly.length], [1, 1]);
    const daysAhead = ([job]) => Math.round((job.nextRunAt - Date.now()) / 86400000);
    assert.deepEqual([daysAhead(daily), daysAhead(weekly)], [1, 7]);
    await scheduler.cancelAnalyticsReport('daily-one');
    assert.deepEqual([(await report('daily-one')).length, (await report('weekly-one')).length], [0, 1]);

    // Reports from before shared one job; at the start each gets its own.
    const mongoose = require('mongoose');
    await mongoose.connect(memory.getUri());
    const AnalyticsReport = require('../../models/AnalyticsReport');
    const make = (status) => AnalyticsReport.create({ ownerUid: 'u', frequency: 'daily', scope: 'overview', recipientEmails: ['a@example.com'], status });
    const [first, second, paused] = [await make('active'), await make('active'), await make('paused')];
    await agenda.every('1 day', 'send analytics report', { reportId: String(second._id) }, { skipImmediate: true });
    await scheduler.repairReportJobs();
    await scheduler.repairReportJobs();
    for (const [doc, count] of [[first, 1], [second, 1], [paused, 0]]) assert.equal((await report(String(doc._id))).length, count);
    assert.equal(await jobs.countDocuments({ name: 'send analytics report', type: 'single' }), 0);
    await mongoose.disconnect();
    process.stdout.write('REAL_AGENDA_OK\n');
  } finally {
    if (client) await client.close();
    if (scheduler) await scheduler.stopAgenda();
    await memory.stop();
  }
}

// Exit explicitly, as the server does on SIGTERM: Agenda can leave an internal
// timer pending after stop(), which made this script hang intermittently.
main().then(() => process.exit(0), err => { console.error(err); process.exit(1); });
