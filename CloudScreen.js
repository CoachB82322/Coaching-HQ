import React, {useEffect, useState} from 'react';
import {View, Text, TextInput, Pressable, ScrollView, Alert, StyleSheet, Share} from 'react-native';
import {supabase} from './supabaseClient';
import {getTeams, createTeam, getAthletes, pushNewAthletes, mergeRoster, publishCompletedSession, getCompletedSessions} from './cloudService';

export default function CloudScreen({roster, sessions=[], onMergeRoster, onSessionCloudId}) {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [teamName, setTeamName] = useState('University of Saint Mary');
  const [teams, setTeams] = useState([]);
  const [teamId, setTeamId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cloudSessions,setCloudSessions]=useState([]);
  const [inviteCode,setInviteCode]=useState('');
  const [joinCode,setJoinCode]=useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({data, error}) => { if (!error) setUser(data.user || null); });
    const {data: {subscription}} = supabase.auth.onAuthStateChange((_event, session) => { setUser(session?.user || null); });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!user || !supabase) {setTeams([]); setTeamId(null); return;}
    getTeams(supabase).then(found => {setTeams(found); setTeamId(id => found.some(t => t.id === id) ? id : found[0]?.id || null);})
      .catch(e => setMessage(e.message));
  }, [user?.id]);
  const run = async fn => {
    if (busy) return;
    setBusy(true); setMessage('');
    try {await fn();}
    catch(e) {setMessage(e.message || String(e));}
    finally {setBusy(false);}
  };
  const authenticate = signup => run(async () => {
    if (!email.trim() || !password) throw Error('Enter an email and password.');
    const {data, error} = signup
      ? await supabase.auth.signUp({email: email.trim(), password})
      : await supabase.auth.signInWithPassword({email: email.trim(), password});
    if (error) throw error;
    setPassword('');
    setMessage(signup && !data.session ? 'Check your email to confirm your account, then sign in.' : 'Signed in.');
  });
  const addTeam = () => run(async () => {
    if (teamName.trim().length < 2) throw Error('Enter a team name.');
    const created = await createTeam(supabase, teamName, user.id);
    setTeams(current => [...current, created]); setTeamId(created.id);
    setMessage('Team created. You are the team owner.');
  });
  const uploadRoster = () => run(async () => {
    if (!teamId) throw Error('Select a team.');
    const existing = await getAthletes(supabase, teamId);
    const count = await pushNewAthletes(supabase, teamId, roster.filter(a => !a.cloudId), existing);
    setMessage(`Added ${count} new athletes to the team roster. Existing cloud athletes unchanged.`);
  });
  const downloadRoster = () => run(async () => {
    if (!teamId) throw Error('Select a team.');
    const remote = await getAthletes(supabase, teamId);
    onMergeRoster(remote);
    setMessage(`Merged ${remote.length} cloud athletes into your local roster. No local entries deleted.`);
  });
  const publishSession = session => run(async () => {
    if(!teamId)throw Error('Select a team.');
    const result=await publishCompletedSession(supabase,teamId,session,ids=>onSessionCloudId(session.id,ids));
    setMessage(`Published ${result.events} timing records. You can safely publish again without duplicates.`);
    setCloudSessions(await getCompletedSessions(supabase,teamId));
  });
  const refreshResults=()=>run(async()=>{setCloudSessions(await getCompletedSessions(supabase,teamId));setMessage('Shared results refreshed.');});
  const createInvite=()=>run(async()=>{
    if(!teamId)throw Error('Select a team.');
    const {data,error}=await supabase.rpc('create_team_invite',{p_team_id:teamId,p_days:7,p_max_uses:10});
    if(error)throw error;setInviteCode(data);setMessage('Invitation created: valid for 7 days, up to 10 coaches.');
  });
  const joinTeam=()=>run(async()=>{
    const code=joinCode.trim();if(!code)throw Error('Enter an invitation code.');
    const {error}=await supabase.rpc('join_team_with_invite',{p_code:code});if(error)throw error;
    const found=await getTeams(supabase);setTeams(found);setTeamId(found[found.length-1]?.id||null);setJoinCode('');setMessage('Successfully joined a team.');
  });
  const button = (label, fn, disabled = false) => <Pressable accessibilityRole="button" disabled={busy || disabled}
    onPress={fn} style={[s.btn, (busy || disabled) && {opacity: .45}]}><Text style={s.btnLabel}>{label}</Text></Pressable>;
  if (!supabase) return <View style={s.page}><Text style={s.title}>Cloud connection not configured</Text>
    <Text style={s.body}>Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to your local .env file, then restart Expo. Never use a secret or service-role key in the app.</Text></View>;
  return <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>Team cloud</Text>
    <Text style={s.body}>Optional coaching accounts and roster transfer. Completed single-block sessions can be published to the team cloud. Multi-block workout publishing is not enabled yet; use the Excel export for those workouts. Live timing remains local.</Text>
    {!user ? <>
      <Text style={s.label}>Email</Text><TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"/>
      <Text style={s.label}>Password</Text><TextInput style={s.input} value={password} onChangeText={setPassword} secureTextEntry />
      {button('Sign in', () => authenticate(false))}
      {button('Create coach account', () => authenticate(true))}
    </> : <>
      <Text style={s.body}>Signed in: {user.email}</Text>
      {teams.map(t => <Pressable key={t.id} onPress={() => setTeamId(t.id)} style={[s.team, teamId === t.id && s.activeTeam]}>
        <Text style={s.body}>{teamId === t.id ? '✓ ' : ''}{t.name}</Text>
      </Pressable>)}
      <Text style={s.label}>New team name</Text><TextInput style={s.input} value={teamName} onChangeText={setTeamName}/>
      {button('Create team', addTeam)}
      <Text style={s.label}>Join another coach's team</Text>
      <TextInput style={s.input} value={joinCode} onChangeText={setJoinCode} autoCapitalize="none" placeholder="Paste invitation code" placeholderTextColor="#8292a3" />
      {button('Join team with code',joinTeam)}
      {button('Create 7-day team invitation (owner only)',createInvite,!teamId)}
      {!!inviteCode && <View style={s.team}><Text selectable style={s.body}>{inviteCode}</Text>{button('Share invitation code',()=>Share.share({message:`Coaching HQ team invitation code: ${inviteCode} (expires in 7 days). Create an account, then choose Join team with code.`}))}</View>}
      {button('Upload new local athletes', () => Alert.alert('Upload roster?', 'This will add local athlete names and training groups to your selected team in Supabase.', [{text:'Cancel',style:'cancel'},{text:'Upload',onPress:uploadRoster}]), !teamId)}
      {button('Download team athletes to phone', downloadRoster, !teamId)}
      <Text style={s.label}>Completed single-block sessions</Text>
      {sessions.filter(session=>(!session.steps || session.steps.length<=1)&&session.entries.length&&session.entries.every(e=>e.finished&&e.rep>=session.reps)).map(session=><View key={session.id} style={s.team}>
        <Text style={s.body}>{session.title} ({session.mode})</Text>
        {button(session.cloudSessionId?'Retry / update published splits':'Publish completed results',()=>publishSession(session),!teamId)}
      </View>)}
      {button('Refresh shared sessions',refreshResults,!teamId)}
      {cloudSessions.map(t=><View key={t.id} style={s.team}><Text style={s.body}>{t.title} · {t.kind} · {t.state}</Text></View>)}
      {button('Sign out', () => run(async () => {const {error} = await supabase.auth.signOut(); if (error) throw error;}))}
    </>}
    {!!message && <Text accessibilityRole="alert" style={s.message}>{message}</Text>}
    <Text style={s.hint}>Important: Results publishing is currently for completed single-block sessions only. Live timers are not synchronized across phones. Do not use cloud features for official meet results yet.</Text>
  </ScrollView>;
}
const s = StyleSheet.create({page:{padding:18,gap:10},title:{fontSize:22,color:'white',fontWeight:'800'},body:{color:'#d9e5ee',fontSize:15},label:{color:'#b4cddd',fontSize:14},input:{backgroundColor:'#233548',color:'white',padding:14,borderRadius:8,fontSize:16},btn:{backgroundColor:'#087d65',padding:14,borderRadius:10},btnLabel:{color:'white',fontWeight:'800',textAlign:'center'},team:{padding:14,backgroundColor:'#243548',borderRadius:9},activeTeam:{borderWidth:2,borderColor:'#4ee2b3'},message:{color:'#c7ffdf',fontSize:14},hint:{color:'#e8c691',fontSize:13,marginTop:12}});
