// Network delivery is at-least-once; the backend's unique session/device_event_id
// constraint makes retries idempotent. Queue survives relaunch in AsyncStorage.
export async function readQueue(storage){try{return JSON.parse(await storage.getItem('coaching-hq-sync-queue')||'[]')}catch{return []}}
export async function enqueue(storage,event){const queued=await readQueue(storage);if(!queued.some(e=>e.device_event_id===event.device_event_id))queued.push(event);await storage.setItem('coaching-hq-sync-queue',JSON.stringify(queued));return queued.length;}
export async function flushQueue(storage,client){const queued=await readQueue(storage);const remaining=[];let uploaded=0;for(const event of queued){try{const {error}=await client.from('timing_events').upsert(event,{onConflict:'session_id,device_event_id',ignoreDuplicates:true});if(error)throw error;uploaded++;}catch(e){remaining.push(event);}}
await storage.setItem('coaching-hq-sync-queue',JSON.stringify(remaining));return {uploaded,pending:remaining.length};}
