const test = require('node:test');
const assert = require('node:assert/strict');
const { split } = require('./timing');
const { getSessionSteps, getCurrentStep, isStepComplete, isEntryComplete, canAdvanceEntry, advanceEntry, getRepRecords, getEntryTimes } = require('./workout');
const session = { steps: [
  { distance: 400, interval: 400, reps: 2, recovery: 60 },
  { distance: 800, interval: 400, reps: 1, recovery: 120 },
  { distance: 200, interval: 200, reps: 1, recovery: 30 }
]};
const athlete = () => ({ start: null, stepIndex: 0, rep: 1, finished: false, splits: [], history: [] });

test('legacy sessions without steps become a single workout block', () => {
  const steps = getSessionSteps({ distance: 800, interval: 400, reps: 6, recovery: 120 });
  assert.equal(steps.length, 1);
  assert.equal(steps[0].distance, 800);
});
test('recovery duration prevents starting the next rep early', () => {
  let entry = advanceEntry(session, athlete(), 1000);
  entry = split(entry, 5000, 400, 400, true);
  assert.equal(canAdvanceEntry(session, entry, 64000), false);
  assert.equal(canAdvanceEntry(session, entry, 65000), true);
});
test('a completed rep advances within a block and preserves its history', () => {
  let entry = advanceEntry(session, athlete(), 1000);
  entry = split(entry, 5000, 400, 400, true);
  assert.equal(isStepComplete(session, entry), false);
  entry = advanceEntry(session, entry, 65000);
  assert.equal(entry.rep, 2);
  assert.equal(entry.stepIndex, 0);
  assert.equal(entry.history.length, 1);
  assert.equal(entry.history[0].distance, 400);
});
test('finishing the final rep advances to the next workout block', () => {
  let entry = athlete();
  entry = advanceEntry(session, entry, 1000);
  entry = split(entry, 5000, 400, 400, true);
  entry = advanceEntry(session, entry, 65000);
  entry = split(entry, 69000, 400, 400, true);
  assert.equal(isStepComplete(session, entry), true);
  entry = advanceEntry(session, entry, 190000);
  assert.equal(entry.stepIndex, 1);
  assert.equal(entry.rep, 1);
  assert.equal(entry.history.length, 2);
  assert.equal(getCurrentStep(session, entry).distance, 800);
});
test('final block completion is detected and cannot be advanced past', () => {
  let entry = { ...athlete(), stepIndex: 2, rep: 1 };
  entry = advanceEntry(session, entry, 1000);
  entry = split(entry, 3000, 200, 200, true);
  assert.equal(isEntryComplete(session, entry), true);
  assert.equal(advanceEntry(session, entry, 4000), entry);
});
test('current split timer resets after each split while total time continues', () => {
  let entry = advanceEntry(session, athlete(), 1000);
  entry = split(entry, 5000, 400, 400, true);
  const times = getEntryTimes({ ...entry, finished: false }, 7000);
  assert.equal(times.total, 6000);
  assert.equal(times.currentSplit, 2000);
});
test('export records retain block number, rep number and block distance', () => {
  let entry = advanceEntry(session, athlete(), 1000);
  entry = split(entry, 5000, 400, 400, true);
  entry = advanceEntry(session, entry, 65000);
  entry = split(entry, 69000, 400, 400, true);
  const records = getRepRecords(session, entry);
  assert.equal(records.length, 2);
  assert.equal(records[0].stepIndex, 0);
  assert.equal(records[1].rep, 2);
  assert.equal(records[1].distance, 400);
});
