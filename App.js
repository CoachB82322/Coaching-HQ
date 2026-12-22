import React,{useEffect,useState,useRef} from 'react';
import {ScrollView,View,Text,TextInput,Pressable,StyleSheet,Alert} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {File,Paths} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {useKeepAwake} from 'expo-keep-awake';
import * as XLSX from 'xlsx';
import CloudScreen from './CloudScreen';
import {mergeRoster} from './cloudService';
const {split,metrics,format}=require('./timing');
const {createClock}=require('./clock');
const {getSessionSteps,getCurrentStep,getCurrentStepIndex,isStepComplete,isEntryComplete,canAdvanceEntry,advanceEntry,getRepRecords,getEntryTimes}=require('./workout');
const clock=createClock();
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
const initial={roster:[],sessions:[]};
const defaultStep=()=>({id:uid(),distance:'800',interval:'400',reps:'6',recovery:'120'});
function Awake(){useKeepAwake();return null;}

export default function App(){return <SafeAreaProvider><AppContent/></SafeAreaProvider>;}

function AppContent(){
 const [data,setData]=useState(initial),[ready,setReady]=useState(false),[page,setPage]=useState('Home'),[active,setActive]=useState(null),[now,setNow]=useState(clock.now()),[name,setName]=useState(''),[group,setGroup]=useState('Distance'),[mode,setMode]=useState('Workout'),[title,setTitle]=useState(''),[distance,setDistance]=useState('800'),[interval,setIntervalM]=useState('400'),[stepsDraft,setStepsDraft]=useState([defaultStep()]),[selected,setSelected]=useState([]),[templates,setTemplates]=useState([]),[templatesReady,setTemplatesReady]=useState(false);
 const undo=useRef(null);
 useEffect(()=>{AsyncStorage.getItem('coaching-hq-v1').then(v=>{if(v)setData(JSON.parse(v));setReady(true)}).catch(()=>Alert.alert('Storage error','Could not load saved sessions. Restart before recording.'));},[]);
 useEffect(()=>{if(ready)AsyncStorage.setItem('coaching-hq-v1',JSON.stringify(data)).catch(()=>Alert.alert('Storage error','Results may not be saved. Export now.'));},[data,ready]);
 useEffect(()=>{AsyncStorage.getItem('coaching-hq-templates-v1').then(v=>{if(v)setTemplates(JSON.parse(v));setTemplatesReady(true)}).catch(()=>setTemplatesReady(true));},[]);
 useEffect(()=>{if(templatesReady)AsyncStorage.setItem('coaching-hq-templates-v1',JSON.stringify(templates)).catch(()=>Alert.alert('Storage error','Saved workout templates could not be stored.'));},[templates,templatesReady]);
 useEffect(()=>{const t=setInterval(()=>setNow(clock.now()),100);return()=>clearInterval(t)},[]);
 const s=data.sessions.find(x=>x.id===active);const live=s?.entries.some(e=>e.start!=null&&!e.finished);
 const update=fn=>setData(d=>({...d,sessions:d.sessions.map(x=>x.id===active?fn(x):x)}));
 const field=(label,value,change,numeric=false)=><View style={{marginBottom:8}}><Text style={st.label}>{label}</Text><TextInput style={st.input} value={String(value??'')} onChangeText={change} keyboardType={numeric?'numeric':'default'} placeholderTextColor='#8292a3'/></View>;
 const button=(label,fn,secondary=false)=><Pressable onPress={fn} style={[st.btn,secondary&&st.secondary]}><Text style={st.btnText}>{label}</Text></Pressable>;
 const smallButton=(label,fn,kind='primary',disabled=false)=><Pressable disabled={disabled} onPress={fn} style={[st.smallBtn,kind==='secondary'&&st.secondary,kind==='danger'&&st.danger,disabled&&st.disabled]}><Text style={st.smallBtnText}>{label}</Text></Pressable>;
 const updateStepDraft=(id,key,value)=>setStepsDraft(old=>old.map(step=>step.id===id?{...step,[key]:value}:step));
 const startNewWorkout=()=>{setMode('Workout');setTitle('');setSelected([]);setStepsDraft([defaultStep()]);setPage('Setup');};
 const startNewRace=()=>{setMode('Race');setTitle('');setSelected([]);setDistance('800');setIntervalM('400');setPage('Setup');};
 const addStep=()=>setStepsDraft(old=>[...old,{id:uid(),distance:'400',interval:'400',reps:'4',recovery:'60'}]);
 const removeStep=id=>setStepsDraft(old=>old.length>1?old.filter(step=>step.id!==id):old);
 const parsedDraftSteps=()=>mode==='Race'?[{distance:Number(distance),interval:Number(interval),reps:1,recovery:0}]:stepsDraft.map(step=>({distance:Number(step.distance),interval:Number(step.interval),reps:Number(step.reps),recovery:Number(step.recovery)}));
 const validSteps=steps=>steps.length>0&&steps.every(step=>Number.isFinite(step.distance)&&Number.isFinite(step.interval)&&Number.isFinite(step.reps)&&Number.isFinite(step.recovery)&&step.distance>0&&step.interval>0&&step.interval<=step.distance&&step.reps>=1&&Number.isInteger(step.reps)&&step.recovery>=0);
 const saveTemplate=()=>{const steps=parsedDraftSteps();if(mode!=='Workout'||!title.trim()||!validSteps(steps))return Alert.alert('Check workout','Enter a workout name and valid settings for every block before saving.');const template={id:uid(),title:title.trim(),steps};setTemplates(old=>[template,...old.filter(t=>t.title.toLowerCase()!==template.title.toLowerCase())]);Alert.alert('Workout saved','This workout is now available under Saved workouts on your dashboard.');};
 const applyTemplate=template=>{setMode('Workout');setTitle(template.title);setSelected([]);setStepsDraft(template.steps.map(step=>({id:uid(),distance:String(step.distance),interval:String(step.interval),reps:String(step.reps),recovery:String(step.recovery)})));setPage('Setup');};
 const deleteTemplate=id=>Alert.alert('Delete saved workout?','This removes the saved settings. It does not delete completed sessions.',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>setTemplates(old=>old.filter(t=>t.id!==id))}]);
 const deleteSession=id=>{const target=data.sessions.find(x=>x.id===id);Alert.alert('Delete recent activity?','Delete "'+(target?.title||'this session')+'"? This also removes its saved timing results from this phone. Export first if you need a copy.',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>{setData(old=>({...old,sessions:old.sessions.filter(x=>x.id!==id)}));if(active===id){setActive(null);setPage('Home');}}}]);};
 const action=(ids,kind)=>{const t=clock.now();undo.current=s;update(x=>({...x,entries:x.entries.map(e=>{if(!ids.includes(e.id))return e;if(kind==='start')return advanceEntry(x,e,t);const step=getCurrentStep(x,e);return split(e,t,Number(step.distance),Number(step.interval),kind==='finish');})}));};
 const create=()=>{const steps=parsedDraftSteps();if(!title.trim()||!selected.length||!validSteps(steps))return Alert.alert('Check setup','Enter a workout name, select athletes, and check every distance, split interval, rep count and recovery.');const first=steps[0],id=uid();setData(old=>({...old,sessions:[{id,title:title.trim(),mode,distance:first.distance,interval:first.interval,reps:first.reps,recovery:first.recovery,steps,date:new Date().toISOString(),entries:old.roster.filter(a=>selected.includes(a.id)).map(a=>({...a,start:null,stepIndex:0,rep:1,finished:false,splits:[],history:[]}))},...old.sessions]}));setActive(id);setPage('Live');};
 const exportSession=async x=>{try{const records=x.entries.flatMap(e=>getRepRecords(x,e).map(record=>({athlete:e,record})));const rows=records.flatMap(({athlete,record})=>record.splits.map((v,j)=>({Athlete:athlete.name,Group:athlete.group,'Workout block':(record.stepIndex||0)+1,Rep:record.rep,'Block distance (m)':record.distance,'Split number':j+1,'Split distance (m)':v.distance,'Segment (m)':v.segment,'Split (seconds)':v.duration/1000,'Elapsed (seconds)':v.elapsed/1000})));const repRows=records.map(({athlete,record})=>({Athlete:athlete.name,Group:athlete.group,'Workout block':(record.stepIndex||0)+1,Rep:record.rep,'Block distance (m)':record.distance,'Time (seconds)':record.splits.length?record.splits[record.splits.length-1].elapsed/1000:null,Complete:record.splits.length?record.splits[record.splits.length-1].distance===record.distance:false}));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),'Splits');XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(repRows),'Reps');XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet([{Session:x.title,Type:x.mode,Date:x.date,Blocks:getSessionSteps(x).length,'Total planned meters':getSessionSteps(x).reduce((sum,step)=>sum+Number(step.distance)*Number(step.reps),0)}]),'Session');XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(getSessionSteps(x).map((step,index)=>({'Block':index+1,'Distance (m)':step.distance,'Split interval (m)':step.interval,Reps:step.reps,'Recovery (seconds)':step.recovery}))),'Workout plan');const f=new File(Paths.cache,'coaching-'+x.id+'.xlsx');f.write(new Uint8Array(XLSX.write(wb,{type:'array',bookType:'xlsx'})));await Sharing.shareAsync(f.uri,{mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}catch(e){Alert.alert('Export failed',String(e));}};
 if(!ready||!templatesReady)return <SafeAreaView style={st.root} edges={['top','bottom']}><Text style={st.text}>Loading saved data…</Text></SafeAreaView>;
 return <SafeAreaView style={st.root} edges={['top','bottom']}>
   {live&&<Awake/>}
   <View style={st.header}><Text style={st.kicker}>TRACK & FIELD / CROSS COUNTRY</Text><Text style={st.heading}>COACHING HQ</Text></View>
   <ScrollView contentContainerStyle={st.content} keyboardShouldPersistTaps="handled">
     {page==='Home'&&<>
       <Text style={st.h2}>Coach dashboard</Text>
       {button('New workout',startNewWorkout)}
       {button('New race',startNewRace)}
       {templates.length>0&&<>
         <Text style={st.h2}>Saved workouts</Text>
         {templates.map(template=><View key={template.id} style={st.cardCompact}>
           <Text style={st.cardTitle}>{template.title}</Text>
           <Text style={st.mutedSmall}>{template.steps.map((step,index)=>(index+1)+'. '+step.reps+' × '+step.distance+'m · '+step.recovery+'s rest').join('   |   ')}</Text>
           <View style={st.row}>{smallButton('Use workout',()=>applyTemplate(template))}{smallButton('Delete',()=>deleteTemplate(template.id),'danger')}</View>
         </View>)}
       </>}
       <Text style={st.h2}>Recent sessions</Text>
       {data.sessions.length===0&&<Text style={st.label}>No recent sessions yet.</Text>}
       {data.sessions.map(x=><View key={x.id} style={st.cardCompact}>
         <Text style={st.cardTitle}>{x.title} · {x.mode}</Text>
         <Text style={st.mutedSmall}>{new Date(x.date).toLocaleString()} · {x.entries.length} athletes</Text>
         <View style={st.row}>{smallButton('Open session',()=>{setActive(x.id);setPage('Live');})}{smallButton('Delete',()=>deleteSession(x.id),'danger')}</View>
       </View>)}
     </>}
     {page==='Cloud'&&<CloudScreen roster={data.roster} sessions={data.sessions} onSessionCloudId={(sessionId,ids)=>new Promise(resolve=>{setData(old=>({...old,sessions:old.sessions.map(x=>x.id===sessionId?{...x,...ids}:x)}));resolve();})} onMergeRoster={remote=>setData(old=>({...old,roster:mergeRoster(old.roster,remote)}))}/>}
     {page==='Roster'&&<>
       <Text style={st.h2}>Athlete roster</Text>
       {field('Athlete name',name,setName)}
       {field('Training group',group,setGroup)}
       {button('Add athlete',()=>{if(!name.trim())return;setData(d=>({...d,roster:[...d.roster,{id:uid(),name:name.trim(),group:group.trim()}]}));setName('');})}
       {data.roster.map(a=><View key={a.id} style={st.cardCompact}><Text style={st.cardTitle}>{a.name}</Text><Text style={st.label}>{a.group}</Text></View>)}
     </>}
     {page==='Setup'&&<>
       <Text style={st.h2}>New {mode.toLowerCase()}</Text>
       {field('Session / workout name',title,setTitle)}
       {mode==='Race'?<>
         {field('Race distance (meters)',distance,setDistance,true)}
         {field('Split interval (meters)',interval,setIntervalM,true)}
       </>:<>
         <Text style={st.h2}>Workout blocks</Text>
         <Text style={st.label}>Build one workout from multiple sets. Each block has its own distance, reps, split interval and recovery.</Text>
         {stepsDraft.map((step,index)=><View key={step.id} style={st.stepCard}>
           <View style={st.stepHeader}><Text style={st.cardTitle}>Block {index+1}</Text>{stepsDraft.length>1&&smallButton('Remove',()=>removeStep(step.id),'danger')}</View>
           {field('Distance per rep (meters)',step.distance,value=>updateStepDraft(step.id,'distance',value),true)}
           {field('Split interval (meters)',step.interval,value=>updateStepDraft(step.id,'interval',value),true)}
           {field('Number of reps',step.reps,value=>updateStepDraft(step.id,'reps',value),true)}
           {field('Recovery after each rep (seconds)',step.recovery,value=>updateStepDraft(step.id,'recovery',value),true)}
         </View>)}
         {button('＋ Add another workout block',addStep,true)}
         {button('Save workout settings for later',saveTemplate,true)}
       </>}
       <Text style={st.h2}>Select athletes</Text>
       {button('Select all',()=>setSelected(data.roster.map(a=>a.id)),true)}
       {data.roster.map(a=><Pressable key={a.id} style={st.cardCompact} onPress={()=>setSelected(v=>v.includes(a.id)?v.filter(i=>i!==a.id):[...v,a.id])}><Text style={st.cardTitle}>{selected.includes(a.id)?'✓':'○'}  {a.name} · {a.group}</Text></Pressable>)}
       {button('Create session',create)}
     </>}
     {page==='Live'&&s&&<>
       <Text style={st.h2}>{s.title}</Text>
       <Text style={st.label}>{s.mode==='Workout'?getSessionSteps(s).length+' workout blocks':'Race'} · {s.entries.length} athletes</Text>
       {smallButton('Start / next rep — all eligible',()=>action(s.entries.filter(e=>canAdvanceEntry(s,e,now)).map(e=>e.id),'start'))}
       {[...new Set(s.entries.map(e=>e.group))].map(g=><View key={g} style={st.row}>
         {smallButton('Start '+g,()=>action(s.entries.filter(e=>e.group===g&&canAdvanceEntry(s,e,now)).map(e=>e.id),'start'),'secondary')}
         {smallButton('Finish '+g,()=>action(s.entries.filter(e=>e.group===g&&e.start!=null&&!e.finished).map(e=>e.id),'finish'),'secondary')}
       </View>)}
       {s.entries.map(e=>{
         const step=getCurrentStep(s,e),stepIndex=getCurrentStepIndex(s,e),stepDone=isStepComplete(s,e),done=isEntryComplete(s,e),canStart=canAdvanceEntry(s,e,now);
         const last=e.splits[e.splits.length-1],times=getEntryTimes(e,now),m=metrics(e,Number(step.distance));
         const recoveryRemaining=e.finished&&!done?Math.max(0,Number(step.recovery||0)*1000-(now-e.start-(last?.elapsed||0))):null;
         const nextStep=getSessionSteps(s)[stepIndex+1];
         return <View key={e.id} style={st.cardCompact}>
           <View style={st.athleteHeader}>
             <Text style={st.cardTitle}>{e.name}</Text>
             <Text style={st.repBadge}>{done?'DONE':'Block '+(stepIndex+1)+'/'+getSessionSteps(s).length+' · Rep '+e.rep+'/'+step.reps}</Text>
           </View>
           <Text style={st.mutedSmall}>{step.distance}m rep · {step.interval}m splits · {step.recovery}s recovery</Text>
           <View style={st.timeRow}>
             <View style={st.timeCell}><Text style={st.timeLabel}>TOTAL</Text><Text style={st.clockSmall}>{format(times.total)}</Text></View>
             <View style={st.timeCell}><Text style={st.timeLabel}>CURRENT SPLIT</Text><Text style={st.splitClock}>{format(times.currentSplit)}</Text></View>
           </View>
           {m&&<Text style={st.mutedSmall}>Projected finish {format(m.prediction)} · Mile pace {format(m.mile)}</Text>}
           {recoveryRemaining!==null&&<Text style={st.recoveryText}>Recovery remaining: {format(recoveryRemaining)}</Text>}
           {stepDone&&!done&&<Text style={st.recoveryText}>Block complete · Next: {nextStep.reps} × {nextStep.distance}m</Text>}
           {done?<Text style={st.doneText}>Workout complete</Text>:e.start==null||e.finished
             ?smallButton(e.finished?(stepDone?'Start next block':'Next rep'):'Start',()=>action([e.id],'start'),'primary',!canStart)
             :<View style={st.row}>{smallButton('SPLIT',()=>action([e.id],'split'))}{smallButton('FINISH',()=>action([e.id],'finish'),'secondary')}</View>}
           {!!e.splits.length&&<View style={st.splitList}>{e.splits.map((v,i)=><Text key={i} style={st.splitItem}>{v.distance}m · {format(v.duration)}</Text>)}</View>}
         </View>;
       })}
       {button('Undo last timing action',()=>{if(undo.current?.id===s.id){const old=undo.current;undo.current=null;update(()=>old);}},true)}
       {button('Export Excel workbook',()=>exportSession(s))}
     </>}
   </ScrollView>
   <View style={st.nav}>
     {['Home','Roster','Cloud'].map(p=><Pressable key={p} style={st.navItem} onPress={()=>setPage(p)}><Text style={[st.navText,page===p&&st.navActive]}>{p}</Text></Pressable>)}
     {s&&<Pressable style={st.navItem} onPress={()=>setPage('Live')}><Text style={[st.navText,page==='Live'&&st.navActive]}>Timing</Text></Pressable>}
   </View>
 </SafeAreaView>;
}
const st=StyleSheet.create({
 root:{flex:1,backgroundColor:'#101d2b'},
 header:{paddingHorizontal:18,paddingTop:10,paddingBottom:12,borderBottomWidth:1,borderColor:'#344657'},
 kicker:{color:'#9eb4c9',fontSize:10,letterSpacing:2},
 heading:{color:'#fff',fontSize:25,fontWeight:'900'},
 content:{padding:12,gap:8,paddingBottom:18},
 h2:{color:'#fff',fontSize:20,fontWeight:'700',marginVertical:6},
 text:{color:'#fff',fontSize:15,fontWeight:'600'},
 label:{color:'#b8c9d8',fontSize:12,marginVertical:3},
 input:{backgroundColor:'#233548',color:'#fff',padding:11,borderRadius:8,fontSize:16},
 btn:{backgroundColor:'#087d65',padding:13,borderRadius:10,marginVertical:3,flexShrink:1},
 secondary:{backgroundColor:'#344b61'},
 danger:{backgroundColor:'#8b3540'},
 btnText:{color:'#fff',fontWeight:'800',textAlign:'center',fontSize:15},
 smallBtn:{backgroundColor:'#087d65',paddingHorizontal:11,paddingVertical:8,borderRadius:8,marginVertical:2,flexShrink:1},
 smallBtnText:{color:'#fff',fontWeight:'800',textAlign:'center',fontSize:12},
 disabled:{opacity:0.35},
 card:{backgroundColor:'#1c2e40',padding:14,borderRadius:10,marginVertical:3},
 cardCompact:{backgroundColor:'#1c2e40',padding:10,borderRadius:10,marginVertical:3,gap:4},
 cardTitle:{color:'#fff',fontSize:14,fontWeight:'800'},
 mutedSmall:{color:'#b8c9d8',fontSize:11},
 stepCard:{backgroundColor:'#1c2e40',padding:12,borderRadius:10,marginVertical:4},
 stepHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:4},
 row:{flexDirection:'row',gap:6,flexWrap:'wrap',alignItems:'center'},
 athleteHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:6,flexWrap:'wrap'},
 repBadge:{color:'#76e0bd',fontSize:11,fontWeight:'800'},
 timeRow:{flexDirection:'row',gap:8,marginTop:5,marginBottom:3},
 timeCell:{flex:1,backgroundColor:'#132437',padding:7,borderRadius:8},
 timeLabel:{color:'#9eb4c9',fontSize:9,fontWeight:'800',letterSpacing:1},
 clockSmall:{color:'#fff',fontSize:24,fontWeight:'900',fontVariant:['tabular-nums']},
 splitClock:{color:'#7de4c0',fontSize:21,fontWeight:'800',fontVariant:['tabular-nums']},
 recoveryText:{color:'#f1ce8b',fontSize:11,fontWeight:'700'},
 doneText:{color:'#76e0bd',fontSize:12,fontWeight:'900',paddingVertical:5},
 splitList:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:4},
 splitItem:{color:'#b8c9d8',fontSize:10},
 nav:{flexDirection:'row',justifyContent:'space-around',alignItems:'center',paddingHorizontal:8,paddingTop:8,paddingBottom:8,backgroundColor:'#203245',borderTopWidth:1,borderColor:'#344657'},
 navItem:{flex:1,alignItems:'center',paddingVertical:7},
 navText:{color:'#d6e2ed',fontSize:12,fontWeight:'700'},
 navActive:{color:'#76e0bd'}
});
