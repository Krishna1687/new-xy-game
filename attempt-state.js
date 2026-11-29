// Permanent rewards/unlocks and each authored level's latest attempt have
// separate persisted ownership. Flat fields remain engine compatibility views.
export const ATTEMPT_SCOPES=Object.freeze({
 sky:{areas:['nest','bridge'],entry:'nest',fields:['levelRun','levelRosterVersion','defeatedEnemies','portalActivated','previousLevelRun']},
 shrine:{areas:['shrine'],entry:'shrine',fields:['shrineRun','shrineRosterVersion','shrineDefeated','shrineAltarActive']},
 sanctuary:{areas:['sanctuary'],entry:'sanctuary',fields:['sanctuaryRun','sanctuaryDefeated']},
 canopy:{areas:['canopy'],entry:'canopy',fields:['forestRun','forestRosterVersion','forestDefeated','forestComplete','forestCheckpoint']},
 moonlit:{areas:['moonlit'],entry:'moonlit',fields:['moonlitRun','moonlitComplete']},
});
export const scopeFor=area=>Object.keys(ATTEMPT_SCOPES).find(k=>ATTEMPT_SCOPES[k].areas.includes(area))||null;
const fields=new Set(Object.values(ATTEMPT_SCOPES).flatMap(s=>s.fields));
const controls=new Set(['attemptSchema','attempts','activeAttempt','saveEpoch','runSequence','campaignCheckpoint','replaySession','replayReturn','permanent','checkpoint','version']);
const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const stateFor=(p,key)=>Object.fromEntries(ATTEMPT_SCOPES[key].fields.filter(f=>p[f]!==undefined).map(f=>[f,copy(p[f])]));
const fresh=key=>({sky:{levelRosterVersion:1,defeatedEnemies:[],portalActivated:false},shrine:{shrineRosterVersion:1,shrineDefeated:[],shrineAltarActive:false},
 sanctuary:{sanctuaryDefeated:false},canopy:{forestRosterVersion:2,forestDefeated:[],forestComplete:false,forestCheckpoint:'entrance'},moonlit:{moonlitComplete:false}}[key]);
const runField=key=>({sky:'levelRun',shrine:'shrineRun',sanctuary:'sanctuaryRun',canopy:'forestRun',moonlit:'moonlitRun'}[key]);
export const checkpointArea=checkpoint=>checkpoint?.startsWith('canopy-')?'canopy':({ 'nest-entrance':'nest','bridge-entrance':'bridge','shrine-entrance':'shrine','sanctuary-entrance':'sanctuary','moonlit-entrance':'moonlit'}[checkpoint]||null);
export const entranceFor=area=>area==='canopy'?'canopy-entrance':area+'-entrance';
function newId(p,key){p.runSequence=(p.runSequence||0)+1;return `${key}:${p.saveEpoch||0}:${p.runSequence}:${globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}`;}
export function expandAttemptSave(saved){
 if(saved.attemptSchema!==1||!saved.permanent||!saved.attempts)return saved;
 const p={...saved,...saved.permanent};
 for(const [key,attempt] of Object.entries(saved.attempts))if(ATTEMPT_SCOPES[key]&&attempt?.state)
  for(const f of ATTEMPT_SCOPES[key].fields)if(attempt.state[f]!==undefined)p[f]=copy(attempt.state[f]);
 const active=saved.attempts[saved.activeAttempt?.scope];
 if(active?.runId===saved.activeAttempt?.runId)p.checkpoint=active.checkpoint||p.checkpoint;
 return p;
}
export function attachAttempts(p,saved={}){
 p.attemptSchema=1;p.saveEpoch=Number.isSafeInteger(saved.saveEpoch)?saved.saveEpoch:0;p.runSequence=Number.isSafeInteger(saved.runSequence)?saved.runSequence:0;
 p.campaignCheckpoint=saved.permanent?.checkpoint??saved.campaignCheckpoint??p.checkpoint??null;
 p.replaySession=saved.replaySession===true;p.attempts={};
 p.replayReturn=saved.replayReturn?copy(saved.replayReturn):null;
 for(const key of Object.keys(ATTEMPT_SCOPES)){
  const old=saved.attemptSchema===1?saved.attempts?.[key]:null;
  p.attempts[key]={runId:typeof old?.runId==='string'?old.runId:newId(p,key),scope:key,
   selectedLevel:ATTEMPT_SCOPES[key].areas.includes(old?.selectedLevel)?old.selectedLevel:ATTEMPT_SCOPES[key].entry,
   checkpoint:typeof old?.checkpoint==='string'?old.checkpoint:entranceFor(ATTEMPT_SCOPES[key].entry),replay:old?.replay===true,state:stateFor(p,key)};
 }
 const a=saved.activeAttempt;p.activeAttempt=a&&p.attempts[a.scope]?.runId===a.runId?{...a}:null;
 return p;
}
export function selectAttempt(p,area){
 const key=scopeFor(area);if(!key)return null;
 const attempt=p.attempts[key];attempt.selectedLevel=area;p.activeAttempt={scope:key,runId:attempt.runId,selectedLevel:area};return attempt;
}
export function packAttemptSave(p){
 if(!p.attemptSchema)attachAttempts(p,p);
 for(const key of Object.keys(ATTEMPT_SCOPES))p.attempts[key].state=stateFor(p,key);
 const a=p.activeAttempt&&p.attempts[p.activeAttempt.scope];
 if(a)a.checkpoint=p.checkpoint||entranceFor(a.selectedLevel);
 if(!p.replaySession)p.campaignCheckpoint=p.checkpoint||p.campaignCheckpoint;
 const permanent=Object.fromEntries(Object.entries(p).filter(([k])=>!fields.has(k)&&!controls.has(k)).map(([k,v])=>[k,copy(v)]));
 permanent.checkpoint=p.campaignCheckpoint;
 return {...copy(p),version:3,attemptSchema:1,permanent};
}
export function forkReplay(p,area,{wholeWorld=false}={}){
 const key=scopeFor(area);if(!key)return null;
 const next=copy(p);next.saveEpoch=(p.saveEpoch||0)+1;next.replaySession=true;
 // Optional whole-world replay resets its authored included stages together.
 const scopes=wholeWorld?(key==='sky'||key==='shrine'||key==='sanctuary'?['sky','shrine','sanctuary']:['canopy','moonlit']):[key];
 const sharedRun=newId(next,key);
 next.replayReturn??={attempts:{},checkpoint:p.campaignCheckpoint};
 for(const scope of scopes){
  next.replayReturn.attempts[scope]??=copy(p.attempts[scope]);
  const state={...fresh(scope),[runField(scope)]:(p[runField(scope)]||1)+1};Object.assign(next,state);
  if(scope==='sky')delete next.previousLevelRun;
  const selected=scope===key?area:ATTEMPT_SCOPES[scope].entry;
  next.attempts[scope]={runId:sharedRun,scope,selectedLevel:selected,checkpoint:entranceFor(selected),replay:true,state:stateFor(next,scope)};
 }
 next.checkpoint=entranceFor(area);selectAttempt(next,area);return next;
}
export function returnToCampaign(p){
 const next=copy(p);next.saveEpoch=(p.saveEpoch||0)+1;
 for(const [key,attempt] of Object.entries(p.replayReturn?.attempts||{}))if(ATTEMPT_SCOPES[key]){
  next.attempts[key]=copy(attempt);Object.assign(next,copy(attempt.state));
 }
 next.replaySession=false;next.replayReturn=null;next.checkpoint=p.campaignCheckpoint;next.activeAttempt=null;return next;
}
export function completedAttempt(p,area){
 if(area==='nest')return new Set((p.defeatedEnemies||[]).filter(id=>id.startsWith('sky-nest-'))).size===6;
 if(area==='bridge')return new Set(p.defeatedEnemies||[]).size===12;
 if(area==='shrine')return new Set(p.shrineDefeated||[]).size===8;
 if(area==='sanctuary')return p.sanctuaryDefeated===true;
 if(area==='canopy')return new Set(p.forestDefeated||[]).size===15;
 return area==='moonlit'&&p.moonlitComplete===true;
}
export function currentRunSource(game,source){
 return (!source?.runId||source.runId===game.runId)&&(!source?.encounterId||source.encounterId===game.encounterId||source.encounterId===game.gate?.id);
}
export function runStamp(game){return {runId:game.runId,encounterId:game.encounterId};}
