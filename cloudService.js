// Explicit, opt-in cloud operations. Timing stays local until a tested
// offline-first event-sync layer is implemented.
export const normalizeName = name => {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  return {first_name: words[0] || '', last_name: words.slice(1).join(' ') || '—'};
};

export async function getTeams(client) {
  const {data, error} = await client.from('teams').select('id,name,owner_user_id,created_at').order('created_at');
  if (error) throw error;
  return data || [];
}

export async function createTeam(client, name, userId) {
  const {data, error} = await client.from('teams')
    .insert({name: String(name).trim(), owner_user_id: userId})
    .select('id,name,owner_user_id,created_at').single();
  if (error) throw error;
  return data;
}

export async function getAthletes(client, teamId) {
  const {data, error} = await client.from('athletes')
    .select('id,first_name,last_name,event_group,gender,active')
    .eq('team_id', teamId).eq('active', true)
    .order('last_name');
  if (error) throw error;
  return data || [];
}

export async function pushNewAthletes(client, teamId, local, existing) {
  // Name/group comparison is for convenience, not a unique athlete identity.
  // Entries with matching names and groups are skipped; existing rows never overwritten.
  const key = (a, b, g) => `${String(a).trim().toLocaleLowerCase()}|${String(b).trim().toLocaleLowerCase()}|${String(g || '').trim().toLocaleLowerCase()}`;
  const seen = new Set(existing.map(a => key(a.first_name, a.last_name, a.event_group)));
  const uploads = [];
  for (const athlete of local) {
    const n = normalizeName(athlete.name);
    if (!n.first_name) continue;
    const signature = key(n.first_name, n.last_name, athlete.group);
    if (seen.has(signature)) continue;
    seen.add(signature);
    uploads.push({team_id: teamId, ...n, event_group: athlete.group || null, gender: 'unspecified'});
  }
  if (!uploads.length) return 0;
  const {error} = await client.from('athletes').insert(uploads);
  if (error) throw error;
  return uploads.length;
}

export function mergeRoster(local, remote) {
  const merged = [...local];
  const key = (name, group) => `${String(name || '').trim().toLocaleLowerCase()}|${String(group || '').trim().toLocaleLowerCase()}`;
  for (const a of remote) {
    const name = `${a.first_name} ${a.last_name === '—' ? '' : a.last_name}`.trim();
    const group = a.event_group || 'Unassigned';
    let pos = merged.findIndex(entry => entry.cloudId === a.id);
    if (pos < 0) pos = merged.findIndex(entry => !entry.cloudId && key(entry.name, entry.group) === key(name, group));
    if (pos >= 0) merged[pos] = {...merged[pos], cloudId: a.id};
    else merged.push({id: `cloud:${a.id}`, cloudId: a.id, name, group});
  }
  return merged;
}

// Upload a completed session to the team's database. UUIDs for this sync are
// persisted to local sessions so a retry never creates a duplicate session.
// Timing events have deterministic IDs; upload is idempotent even after an
// interrupted network request. This is completed-session sync, not live timing.
export async function publishCompletedSession(client, teamId, session, onIdsReady) {
  if (!session.entries.length || session.entries.some(e => !e.finished || e.rep < session.reps))
    throw Error('Finish every athlete’s final rep before publishing the session.');
  const {randomUUID, digestStringAsync, CryptoDigestAlgorithm}=await import('expo-crypto');
  const cloudId=session.cloudSessionId || randomUUID();
  if(!session.cloudSessionId) await onIdsReady({cloudSessionId:cloudId});
  const remoteRoster=await getAthletes(client,teamId);
  const match=e=>{
    if(e.cloudId){const hit=remoteRoster.find(r=>r.id===e.cloudId);if(hit)return hit;}
    const name=normalizeName(e.name);
    return remoteRoster.find(r=>r.first_name.toLowerCase()===name.first_name.toLowerCase()&&r.last_name.toLowerCase()===name.last_name.toLowerCase()&&String(r.event_group||'').toLowerCase()===String(e.group||'').toLowerCase());
  };
  for(const e of session.entries)if(!match(e))throw Error(`Upload or download the athlete roster before publishing. Missing: ${e.name}`);
  const {data:userData,error:userError}=await client.auth.getUser();if(userError||!userData?.user)throw Error('Sign in first.');
  const {error:se}=await client.from('sessions').upsert({id:cloudId,team_id:teamId,kind:session.mode==='Race'?'race':'workout',title:session.title,event_distance_m:session.distance,split_distance_m:session.interval,planned_reps:session.reps,recovery_seconds:session.recovery,state:'completed',created_by:userData.user.id,started_at:session.date},{onConflict:'id'});if(se)throw se;
  const assigned=session.entries.map(e=>({session_id:cloudId,team_id:teamId,athlete_id:match(e).id}));
  const {error:ae}=await client.from('session_athletes').upsert(assigned,{onConflict:'session_id,athlete_id',ignoreDuplicates:true});if(ae)throw ae;
  const events=[];
  const mkId=async payload=>{const hash=await digestStringAsync(CryptoDigestAlgorithm.SHA256,payload);return `${hash.slice(0,8)}-${hash.slice(8,12)}-4${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`;};
  for(const e of session.entries){
    const all=[...e.history,{rep:e.rep,splits:e.splits}];
    for(const rep of all){
      for(let i=0;i<rep.splits.length;i++){
        const v=rep.splits[i];const isLast=i===rep.splits.length-1&&v.distance>=session.distance;
        const eventId=await mkId([cloudId,match(e).id,rep.rep,i].join(':'));
        events.push({team_id:teamId,session_id:cloudId,athlete_id:match(e).id,event_type:isLast?'finish':'split',rep_number:rep.rep,distance_m:v.distance,elapsed_ms:Math.round(v.elapsed),recorded_at:session.date,device_event_id:eventId,recorded_by:userData.user.id});
      }
    }
  }
  for(let i=0;i<events.length;i+=100){const {error}=await client.from('timing_events').upsert(events.slice(i,i+100),{onConflict:'session_id,device_event_id',ignoreDuplicates:true});if(error)throw error;}
  return {sessionId:cloudId,events:events.length};
}

export async function getCompletedSessions(client,teamId){
 const {data,error}=await client.from('sessions').select('id,title,kind,created_at,event_distance_m,state').eq('team_id',teamId).order('created_at',{ascending:false}).limit(30);
 if(error)throw error;return data||[];
}
