import {randomUUID} from 'node:crypto';
import {worldCharacter} from './public/juegos/world-characters.mjs';
import {COURSE_LAYOUT,GYM_CAST,GUIDE_SECONDS,START_DELAY,STEP,botInput,resumeRunner,segmentFrame,spawn,standings,stepRunner,STAGES,upgradeRunnerLayout} from './public/juegos/gym-camila/course.mjs';

const storeKey='gym-camila';
const activePhases=new Set(['lobby','playing','finished']);
const staffActions=new Set(['open','fillUsers','fillBots','removeBots','remove','start','cancel','pause','resume','announce']);
const when=(condition,message)=>{if(!condition)throw Error(message);};
const empty=()=>({id:null,phase:'closed',revision:0,time:0,paused:false,players:[],messages:[],manualEntry:[],layout:COURSE_LAYOUT});
const quiet={dir:0,jump:false};

export function createGymCamila({db,peers,send,sendFrame=(audience,packet)=>audience.forEach(c=>send(c,packet)),canDirect,canPlay,beforeStart,onOpen,onSpeech,now=Date.now,autoTick=true}){
 let game=empty(),queue=Promise.resolve(),lastTick=now(),carry=0,frames=0,durableAt=0,closing=false;
 const input=new Map(),initialization=db.one('SELECT state FROM world_environment WHERE id=?',storeKey).then(row=>{
  if(row){
   const saved=JSON.parse(row.state);
   game={...empty(),...saved,layout:COURSE_LAYOUT};
   if(game.phase==='lobby')for(const player of game.players)player.ready=true;
   if((saved.layout??1)<COURSE_LAYOUT&&game.phase==='playing'){
    game.players=game.players.map(p=>({...p,runner:upgradeRunnerLayout(p.runner,saved.layout)}));
   }
   durableAt=game.time;
  }
  lastTick=now();
 });
 const subscribed=()=>[...peers.values()].filter(c=>c.gymSubscribed&&c.ws.readyState===1);
 const readyPeers=()=>new Map(subscribed().map(c=>[c.user.id,c]));
 const racerFor=id=>game.players.find(p=>!p.bot&&p.id===id);
 const isRacer=id=>!!racerFor(id);
 const engaged=id=>game.phase==='playing'&&isRacer(id);
 function view(c,online=readyPeers()){
  const {players,messages,manualEntry,...state}=game;
  const self=c.user.id;
  return {type:'gym-state',game:{...state,self,staff:c.gymStaff,canJoin:game.phase==='lobby'&&c.gymEligible&&!c.gymWatching,characterId:c.characterId,
   watching:activePhases.has(game.phase)&&!isRacer(self)&&(c.gymWatching||game.phase!=='lobby'),capacity:GYM_CAST.length,messages,
   players:players.map(({runner,...p})=>({...p,connected:p.bot||online.has(p.id)}))}};
 }
 function publish(){
  const online=readyPeers();
  for(const c of online.values())send(c,view(c,online));
 }
 function frame(){
  const rows=game.players.map(({runner:r,id})=>[id,r.stage,Math.round(r.x*10)/10,Math.round(r.y*10)/10,r.parkedAt==null?Math.round(r.vx):0,r.parkedAt==null?Math.round(r.vy):0,
   r.ground,r.face,r.checkpoint,r.falls,Math.round(r.recovery*100)/100,r.finishedAt,input.get(id)?.seq??0,r.coyote,r.buffer,!!r.duck,segmentFrame(r)]);
  const packet={type:'gym-frame',id:game.id,time:game.time,paused:game.paused,players:rows};
  sendFrame(subscribed().filter(c=>(c.ws.bufferedAmount||0)<24000),packet);
 }
 function serial(work){
  const pending=queue.then(work);
  queue=pending.catch(()=>{});
  return pending;
 }
 function save(snapshot){
  return db.run('INSERT INTO world_environment(id,state,updated) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated=excluded.updated',
   storeKey,JSON.stringify(snapshot),now());
 }
 function park(r,time){
  if(r.finishedAt===null&&r.parkedAt==null){r.parkedAt=time;return true;}
  return false;
 }
 function disconnect(c){
  if(!c.gymSubscribed)return;
  c.gymSubscribed=false;
  const racer=racerFor(c.user.id);
  if(!racer)return;
  input.delete(racer.id);
  if(game.phase==='playing'&&park(racer.runner,game.time)){
   const id=game.id;
   void serial(()=>game.id===id&&game.phase==='playing'&&save(game))
    .catch(error=>console.error('Gym Camila: guardado de reconexión',error.message));
  }
  if(game.phase==='lobby'||game.phase==='playing')publish();
 }
 function finish(){
  game.phase='finished';
  game.paused=false;
  game.revision++;
  input.clear();
  frame();
  publish();
  const snapshot=structuredClone(game);
  void serial(()=>save(snapshot)).catch(error=>console.error('Gym Camila: resultados',error.message));
 }
 function tick(timestamp=now()){
  const elapsed=Math.max(0,timestamp-lastTick);
  lastTick=timestamp;
  if(game.phase!=='playing'||game.paused){carry=0;return;}
  // Limit physics catch-up. Wall time still counts after an event-loop stall.
  if(elapsed>1000)game.time+=(elapsed-1000)/1000;
  carry+=Math.min(1000,elapsed)/1000;
  const online=readyPeers();
  let stepped=false;
  while(carry>=STEP-1e-8){
   carry-=STEP;stepped=true;
   game.time+=STEP;
   for(const [index,p] of game.players.entries()){
    if(!p.bot&&!online.has(p.id)){park(p.runner,game.time-STEP);continue;}
    const controls=p.bot?botInput(p.runner,game.time,index):input.get(p.id);
    stepRunner(p.runner,controls&&(p.bot||timestamp-controls.at<850)?controls:quiet,game.time);
    if(controls?.jump)controls.jump=false;
   }
   if(game.players.every(p=>p.runner.finishedAt!==null)){finish();return;}
   if(++frames%3===0)frame();
  }
  if(stepped&&game.time-durableAt>=10){
   durableAt=game.time;
   const snapshot=structuredClone(game);
   void serial(()=>game.id===snapshot.id&&game.phase==='playing'&&save(snapshot)).catch(error=>console.error('Gym Camila: progreso',error.message));
  }
 }
 const timer=autoTick?setInterval(tick,1000/30):null;
 timer?.unref?.();
 const probe=autoTick?setInterval(()=>{
  if(game.phase!=='playing')return;
  for(const c of subscribed()){
   if(!isRacer(c.user.id))continue;
   if((c.gymMissedPongs??0)>=2){disconnect(c);c.ws.terminate();continue;}
   c.gymMissedPongs=(c.gymMissedPongs??0)+1;
   c.ws.ping();
  }
 },3000):null;
 probe?.unref?.();
 const eligible=c=>!c.gymStaff&&GYM_CAST.includes(c.characterId)&&canPlay(c.user,c.characterId);
 const add=(id,characterId,bot)=>({id,characterId,name:worldCharacter(characterId).name,bot,ready:true,slot:0,runner:spawn()});
 function joinLobby(state,c){
  if(state.players.some(p=>!p.bot&&(p.id===c.user.id||p.characterId===c.characterId)))return false;
  const slot=state.players.findIndex(p=>p.bot&&p.characterId===c.characterId);
  const player=add(c.user.id,c.characterId,false);
  if(slot<0)state.players.push(player);else state.players[slot]=player;
  return true;
 }
 function automaticEntry(state,c){
  return c.gymEligible&&!c.gymWatching&&!state.manualEntry.includes(c.user.id)&&joinLobby(state,c);
 }


 async function act(c,m){
  await initialization;
  const self=c.user.id,a=m.action;
  if(a==='subscribe'){
   c.gymStaff=await canDirect(c.user);
   c.gymEligible=!!await eligible(c);
   if(c.ws.readyState!==1)return;
   if(!c.gymSubscribed&&c.gymMissedPongs==null){
    c.gymMissedPongs=0;
    c.ws.on?.('pong',()=>{c.gymMissedPongs=0;});
   }
   c.gymSubscribed=true;
   if(game.phase==='lobby'){
    const next=structuredClone(game);
    if(automaticEntry(next,c)){
     next.revision++;
     await save(next);game=next;
    }
   }
   const racer=racerFor(self);
   if(racer&&game.phase==='playing')resumeRunner(racer.runner,game.time);
   if(racer&&(game.phase==='lobby'||game.phase==='playing'))publish();else send(c,view(c));
   if(game.phase==='playing'||game.phase==='finished')frame();
   return;
  }
  when(c.gymSubscribed,'Entra al lobby de Gym Camila.');
  if(staffActions.has(a))when(await canDirect(c.user),'Solo el staff puede dirigir este reto.');
  when(m.gameId===game.id,'La partida cambió. Revisa el lobby.');
  const mine=game.players.find(p=>p.id===self&&!p.bot);
  if(a==='visit'){
   when(activePhases.has(game.phase)&&!mine,'Todavía no hay una partida para espectar.');
   c.gymWatching=true;send(c,view(c));return;
  }
  if(a==='chat'||a==='announce'){
   when(activePhases.has(game.phase)&&(mine||c.gymWatching||c.gymStaff||game.phase==='playing'),'Entra al reto para usar el chat.');
   const text=typeof m.text==='string'?m.text.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,220):'';
   when(text&&now()-(c.gymLastChat??-Infinity)>=1200,'Escribe un mensaje y espera un momento antes de enviar otro.');
   const mute=await db.one('SELECT muted_until FROM world_contestants WHERE user_id=? AND season=?',self,'antarctica-1');
   when(!(Number(mute?.muted_until)>now()),'Tu chat está silenciado.');
   const announcement=a==='announce';
   const message={id:randomUUID(),userId:self,name:announcement?'María Villegas':mine?.name??c.user.name,text,created:now(),announcement};
   c.gymLastChat=now();game.messages=[...game.messages.slice(-39),message];
   for(const peer of subscribed())send(peer,{type:'gym-chat',gameId:game.id,message});
   if(announcement)void Promise.resolve(onSpeech?.({...message,profile:'maria',speaker:message.name})).catch(()=>{});
   return;
  }
  if(a==='open'){
   when(['closed','finished','cancelled'].includes(game.phase),'Ya hay una partida abierta.');
   const next={...empty(),id:randomUUID(),phase:'lobby',revision:game.revision+1};
   for(const peer of subscribed()){
    peer.gymWatching=false;
    automaticEntry(next,peer);
   }
   await save(next);game=next;input.clear();
   publish();onOpen?.();return;
  }
  if(a==='pause'||a==='resume'){
   when(game.phase==='playing','La carrera no está en curso.');
   game.paused=a==='pause';game.revision++;input.clear();carry=0;lastTick=now();
   await save(game);publish();frame();return;
  }
  if(a==='cancel'){
   when(['lobby','playing'].includes(game.phase),'El reto ya terminó.');
   const next={...game,phase:'cancelled',paused:false,revision:game.revision+1};
   await save(next);game=next;input.clear();publish();return;
  }
  when(game.phase==='lobby','La inscripción está cerrada.');
  const next=structuredClone(game);
  if(a==='join'){
   when(await eligible(c)&&!mine&&joinLobby(next,c),'Tu personaje debe estar activo y su plaza libre.');
   next.manualEntry=next.manualEntry.filter(id=>id!==self);c.gymWatching=false;
  }else if(a==='ready'){
   when(mine,'Primero entra al lobby.');
  }else if(a==='leave'){
   when(mine,'Primero entra al lobby.');
   next.players=next.players.filter(p=>p.id!==self);
   next.manualEntry.push(self);
  }else if(a==='fillUsers'){
   for(const participant of subscribed()){
    participant.gymEligible=!!await eligible(participant);
    automaticEntry(next,participant);
   }
  }else if(a==='fillBots'){
   for(const id of GYM_CAST)if(!next.players.some(p=>p.characterId===id))next.players.push(add('bot-'+id,id,true));
  }else if(a==='removeBots')next.players=next.players.filter(p=>!p.bot);
  else if(a==='remove'){
   const target=next.players.find(p=>p.id===m.target);
   if(target&&!target.bot)next.manualEntry.push(target.id);
   next.players=next.players.filter(p=>p.id!==m.target);
  }
  else if(a==='start'){
   when(next.players.length===GYM_CAST.length,'Completa las '+GYM_CAST.length+' plazas antes de iniciar.');
   const online=readyPeers();
   for(const p of next.players)if(!p.bot){
    const peer=online.get(p.id);
    when(p.ready&&peer&&peer.characterId===p.characterId&&await eligible(peer),'Todos los participantes deben estar conectados y listos.');
   }
   await beforeStart(next.players);
   next.phase='playing';next.time=-(GUIDE_SECONDS+START_DELAY);
   next.players.forEach((p,i)=>{p.runner=spawn();p.slot=i;});
  }else throw Error('Acción desconocida.');
  if(closing)return;
  next.revision++;
  await save(next);game=next;
  if(a==='start'){lastTick=now();carry=0;durableAt=game.time;input.clear();frame();}
  publish();
 }
 function motion(c,m){
  const id=c.user.id;
  if(!c.gymSubscribed||!engaged(id)||m.gameId!==game.id||game.paused||game.time < -START_DELAY||![-1,0,1].includes(m.dir)||!Number.isSafeInteger(m.seq))return;
  const previous=input.get(id),timestamp=now();
  if(m.seq<=(c.gymInputSeq??0)||m.seq<1)return;
  c.gymInputSeq=m.seq;
  input.set(id,{dir:m.dir,vertical:[-1,1].includes(m.vertical)?m.vertical:0,jump:m.jump===true||!!previous?.jump,duck:m.duck===true,at:timestamp,seq:m.seq});
 }
 return {
  active:()=>game.phase==='playing',engaged,tick,
  handle(c,m){if(m?.type!=='gym')return; if(m.action==='motion'){motion(c,m);return;}
   return serial(()=>act(c,m)).catch(error=>send(c,{type:'gym-error',message:error.message}));
  },
  disconnect,
  results:()=>standings(game.players).map(({id,runner:r})=>({id,time:r.finishedAt,stages:r.splits.length,completed:r.stage===STAGES.length-1&&r.finishedAt!==null})),
  close:async()=>{closing=true;clearInterval(timer);clearInterval(probe);await initialization;await queue;if(game.phase==='playing')await save(game);}
 };
}
