// Pure timing rules, in milliseconds. No dependency on UI or network.
const numeric = n => Number.isFinite(Number(n)) ? Number(n) : NaN;
function split(entry, now, distance, interval, finish=false) {
  if(entry.start == null || entry.finished) return entry;
  const prev=entry.splits[entry.splits.length-1];
  const done=prev?.distance ?? 0;
  const next=finish ? distance : Math.min(distance,done+interval);
  const elapsed=Math.max(0,now-entry.start), duration=elapsed-(prev?.elapsed ?? 0);
  if(![next,elapsed,duration].every(Number.isFinite)||next<=done||duration<=0)return entry;
  return {...entry,finished:next>=distance,splits:[...entry.splits,{distance:next,elapsed,duration,segment:next-done}]};
}
function metrics(entry,distance) {
 const s=entry.splits[entry.splits.length-1];
 if(!s||s.segment<=0||s.duration<=0)return null;
 const pace=s.duration/s.segment;
 return {prediction:s.elapsed+Math.max(0,distance-s.distance)*pace,mile:pace*1609.344,km:pace*1000,averageMile:s.elapsed/s.distance*1609.344,averageKm:s.elapsed/s.distance*1000};
}
function format(ms){if(ms==null||!Number.isFinite(ms))return '—';const cs=Math.max(0,Math.round(ms/10));return `${Math.floor(cs/6000)}:${String(Math.floor(cs/100)%60).padStart(2,'0')}.${String(cs%100).padStart(2,'0')}`;}
function nextSplitDistance(lastDistance, total, interval){return Math.min(total,lastDistance+interval);}
// A session-local event can be replayed safely using its stable ID.
function makeEvent({sessionId,athleteId,rep=1,type,distanceM,elapsedMs,deviceId,eventId,recordedAt}){
 if(!sessionId||!athleteId||!deviceId||!eventId||!['start','split','finish','void','correction'].includes(type))throw Error('Invalid timing event');
 return {session_id:sessionId,athlete_id:athleteId,rep_number:rep,event_type:type,distance_m:distanceM??null,elapsed_ms:elapsedMs==null?null:Math.round(elapsedMs),device_event_id:eventId,recorded_at:recordedAt||new Date().toISOString(),device_id:deviceId};
}
// Recompute race split projection, accounting for a short final interval.
function predictionFromSplits(splits, total){if(!splits.length)return null;const last=splits[splits.length-1];if(last.segment<=0||last.duration<=0||last.distance>total)return null;return last.elapsed+(total-last.distance)*last.duration/last.segment;}
module.exports={split,metrics,format,nextSplitDistance,makeEvent,predictionFromSplits,numeric};
