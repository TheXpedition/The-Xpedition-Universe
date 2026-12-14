import {randomUUID} from 'node:crypto';
import {worldCharacter} from './public/juegos/world-characters.mjs';
import {advanceStandingQuiz,answerStandingQuestion,chooseStandingCategory,createStandingQuiz,nextStandingQuizAt,standingQuizView} from './world-last-standing-quiz.mjs';

export const standingCast = Object.freeze(['alice','andromeda','arisantana','bruno','daelly','vitany','guillermo','ivy','roger','sallua','carmine','nacho','luciano','leandro']);
const staffActions = new Set(['open','fillUsers','fillBots','removeBots','remove','start','cancel','announce']);
const observerActions = new Set(['visit','chat']);
const fresh = () => ({id:null, phase:'closed', revision:0, players:[], messages:[], returns:[], winner:null, pausedAt:null, quiz:null, host:null,questionHistory:[]});
const startScore=()=>({points:0,totalMs:0,eliminated:false});
const requireThat = (condition,message) => { if(!condition)throw Error(message); };
export function createLastStanding({db,clients,send,can,canPlay,beforeStart,onReturn,onSpeech,canSpeak,
 now=Date.now,random=Math.random,setTimer=setTimeout,clearTimer=clearTimeout}){
 let state=fresh(),queue=Promise.resolve(),timer,closed=false;
 let answerBatch=null;
 const serial=work=>{
  const job=queue.then(work);
  queue=job.catch(()=>{});
  return job;
 };
 const ready=db.one('SELECT state FROM world_environment WHERE id=?','last-standing').then(async row=>{
  if(!row)return;
  state={...fresh(),...JSON.parse(row.state)};
  if(state.phase==='lobby'||state.phase==='playing'&&!state.quiz){
   state.players=state.players.filter(p=>standingCast.includes(p.characterId)).map(p=>({...startScore(),...p}));
   if(state.phase==='playing'){
    if(state.players.length>=2)state.quiz=createStandingQuiz(now());
    else finish(state,'cancelled');
   }
   await save(state);
  }
  schedule();
 });
 const subscribers=()=>[...clients.values()].filter(c=>c.standingSubscribed&&c.ws.readyState===1);
 const online=id=>subscribers().find(c=>c.user.id===id&&!c.standingObserverOnly);
 const publicPlayers=peers=>{
  const connected=new Set(peers.filter(p=>!p.standingObserverOnly).map(p=>p.user.id));
  return state.players.map(({totalMs,lives,...p})=>({...p,connected:p.bot||connected.has(p.id)}));
 };
 const eligible=async c=>!c.standingObserverOnly&&!c.standingStaff&&standingCast.includes(c.characterId)&&!state.returns.includes(c.user.id)&&(c.wellness?.life?.status??'alive')==='alive'&&await canPlay(c.user);
 const watching=c=>(
  c.standingWatching===state.id&&!!state.id||c.standingObserverOnly&&state.phase==='lobby'||['playing','finished'].includes(state.phase)
 )&&!state.players.some(p=>!p.bot&&p.id===c.user.id&&!p.eliminated);
 function packet(c,players=publicPlayers(subscribers())){
  const {returns,quiz,host,questionHistory,...game}=state;
  return {type:'standing-state',game:{...game,players,quiz:standingQuizView(state,c.standingObserverOnly?null:c.user.id),capacity:standingCast.length,self:c.user.id,
   characterId:c.characterId,staff:c.standingStaff,canJoin:state.phase==='lobby'&&c.standingEligible&&!returns.includes(c.user.id),
   watching:watching(c),canReturn:!c.standingObserverOnly&&returns.includes(c.user.id),serverTime:now()}};
 }
 function publish(){const peers=subscribers(),players=publicPlayers(peers);for(const c of peers)send(c,packet(c,players));}
 function schedule(retryMs){
  clearTimer(timer);
  if(closed||state.phase!=='playing'||!state.quiz)return;
  const delay=retryMs??Math.max(0,nextStandingQuizAt(state)-now());
  timer=setTimer(()=>serial(async()=>{
   if(closed||state.phase!=='playing')return;
   const next=structuredClone(state),previousIntro=next.quiz.intro;
   const changed=advanceStandingQuiz(next,now(),random);
   if(!changed){schedule();return;}
   if(changed==='finished')finish(next,'finished');
   await save(next);publish();
   if(next.quiz.intro&&next.quiz.intro!==previousIntro)speakIntro();
  }).catch(error=>{
   console.error('The Last Standing: no se pudo avanzar el reloj.',error);
   schedule(1500);
  }),delay);
  timer?.unref?.();
 }
 async function save(s,gameChange=true){
  if(gameChange)s.revision++;
  const shown=s.quiz?.used.at(-1);
  if(shown&&!s.questionHistory.includes(shown))s.questionHistory=[...new Set([...s.questionHistory,...s.quiz.used])];
  await db.run('INSERT INTO world_environment(id,state,updated) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated=excluded.updated','last-standing',JSON.stringify(s),now());
  state=s;
  schedule();
 }
 function speakIntro(){
  const intro=state.quiz?.intro;
  if(!intro||!state.host)return;
  const profile=intro.speaker==='Bonju'?'bonju':'maria';
  speak({id:randomUUID(),userId:state.host,name:intro.speaker,profile,...intro,
   eventId:'standing-intro:'+state.id+':'+state.quiz.phase+':'+state.quiz.block,created:now(),announcement:true});
 }
 function speak(message){
  try{
   if(canSpeak())Promise.resolve(onSpeech(message)).catch(()=>{});
  }catch{/* A voice provider must never interrupt the clock. */}
 }
 function enter(s,c,isReady){s.players.push({id:c.user.id,characterId:c.characterId,name:worldCharacter(c.characterId).name,bot:false,ready:isReady,...startScore()});}
 function finish(s,phase){
  if(s.phase==='playing')s.returns=[...new Set([...s.returns,...s.players.filter(p=>!p.bot).map(p=>p.id)])];
  s.phase=phase;s.pausedAt=null;
 }
 function report(c,m,error){
  send(c,{type:'standing-error',message:error.message,action:m.action,questionId:typeof m.questionId==='string'?m.questionId:undefined});
  if(c.standingSubscribed)send(c,packet(c));
 }
 function batchAnswer(c,m,receivedAt){
  if(!answerBatch){
   const batch=[];
   answerBatch=batch;
   void serial(async()=>{
    // Neighboring answers share one durable write and one broadcast.
    await new Promise(setImmediate);
    answerBatch=null;
    await ready;
    const next=structuredClone(state),accepted=[],rejected=[];
    for(const item of batch){
     const {c,m,receivedAt}=item,id=c.user.id;
     try{
      requireThat(c.standingSubscribed,'Entra al lobby de The Last Standing.');
      requireThat(!c.standingObserverOnly,'Tu acceso es de espectador.');
      requireThat(m.gameId===next.id,'La partida cambió. Revisa el lobby.');
      requireThat(next.phase==='playing'&&next.quiz&&next.players.some(p=>p.id===id&&!p.bot&&!p.eliminated),
       'Esta acción está reservada a quienes siguen en las plataformas.');
      answerStandingQuestion(next,id,m.questionId,m.answer,receivedAt);
      accepted.push(item);
     }catch(error){rejected.push({item,error});}
    }
    if(accepted.length){await save(next);publish();}
    for(const {item,error} of rejected)report(item.c,item.m,error);
   }).catch(error=>{
    for(const item of batch)report(item.c,item.m,error);
   }).finally(()=>{for(const item of batch)item.done();});
  }
  return new Promise(done=>answerBatch.push({c,m,receivedAt,done}));
 }
 async function act(c,m,receivedAt){
  await ready;
  const a=m.action,id=c.user.id;
  if(a==='subscribe'){
   c.standingStaff=!c.standingObserverOnly&&await can(c.user,'direct');c.standingEligible=await eligible(c);c.standingSubscribed=true;
   if(m.watching===true&&m.gameId===state.id&&!state.players.some(p=>p.id===id))c.standingWatching=state.id;
   if(state.phase==='lobby'&&state.players.some(p=>p.id===id))publish();
   else send(c,{...packet(c),requestId:Number.isSafeInteger(m.requestId)?m.requestId:undefined});
   return;
  }
  requireThat(c.standingSubscribed,'Entra al lobby de The Last Standing.');
  if(c.standingObserverOnly)requireThat(observerActions.has(a),'Tu acceso es de espectador.');
  if(staffActions.has(a))requireThat(await can(c.user,'direct'),'Solo el staff puede hacer esto.');
  const s=structuredClone(state);
  requireThat(m.gameId===s.id,'La partida cambió. Revisa el lobby.');
  const mine=s.players.find(p=>!p.bot&&p.id===id);
  if(a==='chat'||a==='announce'){
   requireThat(s.id&&['lobby','playing','finished'].includes(s.phase)&&(mine||c.standingStaff||watching(c)),'Entra como participante o espectador para usar el chat.');
   const text=typeof m.text==='string'?m.text.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,220):'';
   requireThat(text,'Escribe un mensaje.');requireThat(now()-(c.standingLastChat||0)>=1200,'Espera un instante antes de volver a enviar.');
   const mute=await db.one('SELECT muted_until FROM world_contestants WHERE user_id=? AND season=?',id,'antarctica-1');
   requireThat(!(Number(mute?.muted_until)>now()),'Tu chat está silenciado.');
   const maria=!c.standingObserverOnly&&c.characterId==='maria-villegas'&&await can(c.user,'direct');
   const msg={id:randomUUID(),userId:id,name:maria?'María Villegas':c.user.name,text,created:now(),announcement:maria||a==='announce',maria};
   s.messages=[...s.messages.slice(-49),msg];await save(s,false);c.standingLastChat=now();
   for(const peer of subscribers())send(peer,{type:'standing-chat',gameId:s.id,message:msg});
   if(maria)speak({...msg,profile:'maria',speaker:msg.name});return;
  }
  if(staffActions.has(a))requireThat(m.revision===s.revision,'El reparto cambió. Revisa los niveles antes de continuar.');
  if(a==='open'){
   requireThat(['closed','cancelled','finished'].includes(s.phase),'Ya hay una partida abierta.');
   const questionHistory=[...new Set([...s.questionHistory,...(s.quiz?.used??[])])];
   Object.assign(s,fresh(),{id:randomUUID(),phase:'lobby',returns:s.returns,revision:s.revision,questionHistory});
  }else if(a==='visit'){
   requireThat(['lobby','playing'].includes(s.phase)&&!mine,'Primero libera tu plaza o espera a que se abra el lobby.');
   c.standingWatching=s.id;send(c,packet(c));return;
  }else if(['fillUsers','fillBots','removeBots','remove','join','ready','leave','start'].includes(a)){
   requireThat(s.phase==='lobby','La inscripción está cerrada.');
   if(a==='fillBots'){
    for(const characterId of standingCast)if(!s.players.some(p=>p.characterId===characterId))
     s.players.push({id:'bot-'+characterId,characterId,name:worldCharacter(characterId).name,ready:true,bot:true,...startScore()});
   }else if(a==='fillUsers'){
    for(const peer of subscribers()){
     if(peer.standingWatching===s.id||!await eligible(peer)||s.players.some(p=>!p.bot&&(p.id===peer.user.id||p.characterId===peer.characterId)))continue;
     s.players=s.players.filter(p=>p.characterId!==peer.characterId);enter(s,peer,true);
    }
   }else if(a==='removeBots')s.players=s.players.filter(p=>!p.bot);
   else if(a==='remove')s.players=s.players.filter(p=>p.id!==m.target);
   else if(a==='join'){
    requireThat(await eligible(c)&&!mine&&!s.players.some(p=>p.characterId===c.characterId),'Tu personaje debe estar activo y su plaza libre.');
    enter(s,c,false);c.standingWatching=null;
   }else if(a==='ready'){requireThat(mine,'Primero entra al lobby.');mine.ready=m.ready===true;}
   else if(a==='leave'){s.players=s.players.filter(p=>p.id!==id);c.standingWatching=null;}
   else{
    requireThat(s.players.length>=2,'Se necesitan al menos dos participantes.');
    for(const p of s.players.filter(p=>!p.bot)){
     const peer=online(p.id);requireThat(peer&&peer.characterId===p.characterId&&p.ready&&await eligible(peer),'Todos los usuarios deben estar conectados, habilitados y listos.');
    }
    const preparedAt=now(),quiz=createStandingQuiz(preparedAt,s.questionHistory,s.players.length);
    await beforeStart(s.players);
    quiz.deadline+=now()-preparedAt;
    s.phase='playing';s.quiz=quiz;s.host=id;
   }
  }else if(a==='choose'){
   requireThat(s.phase==='playing'&&s.quiz&&mine&&!mine.eliminated,'Esta acción está reservada a quienes siguen en las plataformas.');
   requireThat(m.revision===s.revision,'La elección de categoría cambió. Revisa el turno actual.');
   chooseStandingCategory(s,id,m.category,receivedAt,random,now());
  }else if(a==='cancel'){requireThat(['lobby','playing'].includes(s.phase),'El reto ya terminó.');finish(s,'cancelled');}
  else if(a==='return'){requireThat(s.returns.includes(id),'Tu regreso aún no está disponible.');await onReturn(c);s.returns=s.returns.filter(user=>user!==id);}
  else throw Error('Acción desconocida.');
  await save(s);publish();
  if(a==='start')speakIntro();
  if(a==='open')for(const peer of clients.values())if(!peer.standingSubscribed)send(peer,{type:'standing-open'});
  if(a==='return')send(c,{type:'standing-return',url:'/juegos/?view=play'});
 }
 const engaged=id=>state.returns.includes(id)||state.phase==='playing'&&state.players.some(p=>!p.bot&&p.id===id);
 return {active:()=>state.phase==='playing',engaged,returnToArena:async id=>{await ready;return engaged(id);},
  async handle(c,m,receivedAt=now()){
   if(m.type!=='standing')return false;
   if(m.action==='answer')await batchAnswer(c,m,receivedAt);
   else try{await serial(()=>act(c,m,receivedAt));}catch(e){report(c,m,e);}
   return true;
  },
  disconnect(c){if(!c.standingSubscribed)return;c.standingSubscribed=false;if(state.phase==='lobby'&&state.players.some(p=>p.id===c.user.id))publish();},
  close:async()=>{closed=true;clearTimer(timer);await ready;await queue;}
 };
}
