// Shared workout progression helpers. Legacy one-block sessions remain supported.
function getSessionSteps(session) {
  if (Array.isArray(session.steps) && session.steps.length) return session.steps;
  return [{ distance: session.distance, interval: session.interval, reps: session.reps, recovery: session.recovery }];
}
function getCurrentStepIndex(session, entry) {
  const steps = getSessionSteps(session);
  return Math.min(Math.max(0, Number(entry.stepIndex) || 0), steps.length - 1);
}
function getCurrentStep(session, entry) {
  return getSessionSteps(session)[getCurrentStepIndex(session, entry)];
}
function isStepComplete(session, entry) {
  const step = getCurrentStep(session, entry);
  return Boolean(entry.finished && Number(entry.rep) >= Number(step.reps || 1));
}
function isEntryComplete(session, entry) {
  const steps = getSessionSteps(session);
  return isStepComplete(session, entry) && getCurrentStepIndex(session, entry) === steps.length - 1;
}
function canAdvanceEntry(session, entry, now) {
  if (entry.start != null && !entry.finished) return false;
  if (isEntryComplete(session, entry)) return false;
  if (!entry.finished) return true;
  const step = getCurrentStep(session, entry);
  const last = entry.splits && entry.splits.length ? entry.splits[entry.splits.length - 1] : null;
  const restElapsed = entry.start == null ? Infinity : now - entry.start - (last ? last.elapsed : 0);
  return restElapsed >= Number(step.recovery || 0) * 1000;
}
function advanceEntry(session, entry, now) {
  const steps = getSessionSteps(session);
  const index = getCurrentStepIndex(session, entry);
  const step = steps[index];
  if (!canAdvanceEntry(session, entry, now)) return entry;
  if (!entry.finished) return { ...entry, stepIndex: index, start: now, finished: false };
  const history = [...(entry.history || []), {
    rep: entry.rep, stepIndex: index, distance: Number(step.distance),
    interval: Number(step.interval), recovery: Number(step.recovery || 0), splits: entry.splits || []
  }];
  if (Number(entry.rep) < Number(step.reps || 1)) {
    return { ...entry, history, rep: Number(entry.rep) + 1, start: now, finished: false, splits: [] };
  }
  return { ...entry, history, stepIndex: index + 1, rep: 1, start: now, finished: false, splits: [] };
}
function getRepRecords(session, entry) {
  const steps = getSessionSteps(session);
  const index = getCurrentStepIndex(session, entry);
  const current = steps[index];
  const history = (entry.history || []).map(record => ({
    ...record,
    stepIndex: Number(record.stepIndex) || 0,
    distance: Number(record.distance || steps[Number(record.stepIndex) || 0]?.distance || session.distance)
  }));
  if (!entry.splits || !entry.splits.length) return history;
  return [...history, {
    rep: entry.rep, stepIndex: index, distance: Number(current.distance),
    interval: Number(current.interval), recovery: Number(current.recovery || 0), splits: entry.splits
  }];
}
function getEntryTimes(entry, now) {
  const last = entry.splits && entry.splits.length ? entry.splits[entry.splits.length - 1] : null;
  if (entry.start == null || entry.finished) {
    return { total: last ? last.elapsed : null, currentSplit: last ? last.duration : null };
  }
  return {
    total: Math.max(0, now - entry.start),
    currentSplit: Math.max(0, now - entry.start - (last ? last.elapsed : 0))
  };
}
module.exports = { getSessionSteps, getCurrentStepIndex, getCurrentStep, isStepComplete, isEntryComplete, canAdvanceEntry, advanceEntry, getRepRecords, getEntryTimes };
