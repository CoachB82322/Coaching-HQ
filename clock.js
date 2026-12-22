// Uses a monotonic counter for an active JS runtime so a user changing device
// clock during a race does not shift recorded elapsed times. New app launches
// restore from wall time; long-running tests must validate that fallback.
function createClock(monotonicNow=()=>performance.now(),wallNow=()=>Date.now()){
  const firstMono=monotonicNow();
  const firstWall=wallNow();
  let previous=firstWall;
  return {
    now(){const elapsed=Math.max(0,monotonicNow()-firstMono);const candidate=firstWall+elapsed;previous=Math.max(previous,candidate);return previous;},
    reference:{wall:firstWall,monotonic:firstMono}
  };
}
module.exports={createClock};
