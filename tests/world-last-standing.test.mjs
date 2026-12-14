import test from 'node:test';
import assert from 'node:assert/strict';
import {createLastStanding,standingCast} from '../world-last-standing.mjs';
import {standingCategories,standingQuestions} from '../world-last-standing-questions.mjs';
import {advanceStandingQuiz,answerStandingQuestion,createStandingQuiz} from '../world-last-standing-quiz.mjs';

async function fixture(){
 let stored,time=10000,alarm,writes=0;
 const voice=[],messages=new Map(),clients=new Map(),returned=[];
 const db={one:async(sql)=>sql.includes('world_contestants')?null:stored&&{state:stored},run:async(_sql,_id,data)=>{stored=data;writes++;}};
 const options={
  db,clients,can:async(user,action)=>user.id==='staff'&&action==='direct',
  canPlay:async()=>true,send:(c,msg)=>messages.get(c.user.id).push(msg),now:()=>time,
  beforeStart:async()=>{},onReturn:async c=>returned.push(c.user.id),onSpeech:m=>voice.push(m),canSpeak:()=>true,
  random:()=>.9,
  setTimer:(fn,delay)=>(alarm={fn,at:time+delay}),
  clearTimer:id=>{if(id===alarm)alarm=null;}
 };
 let service=createLastStanding(options);
 function connect(id,characterId,standingObserverOnly=false){
  const c={user:{id,name:id},characterId,standingObserverOnly,ws:{readyState:1}};
  clients.set(id,c);messages.set(id,[]);
  return c;
 }
 const staff=connect('staff','maria-villegas'),a=connect('a','luciano'),b=connect('b','nacho'),
  kareli=connect('x','kareli'),vita=connect('y','vita'),observer=connect('observer',null,true);
 const state=c=>messages.get(c.user.id).findLast(m=>m.type==='standing-state')?.game;
 const act=(c,action,fields,receivedAt)=>service.handle(c,{type:'standing',action,gameId:state(c)?.id,revision:state(c)?.revision,...fields},receivedAt);
 const error=c=>messages.get(c.user.id).findLast(m=>m.type==='standing-error');
 const answer=(c,answer,questionId=state(c).quiz.question.id,receivedAt)=>act(c,'answer',{questionId,answer},receivedAt);
 async function to(target){
  while(alarm&&alarm.at<=target){
   const active=alarm;
   time=Math.max(time,active.at);alarm=null;await active.fn();
  }
  time=Math.max(time,target);
 }
 async function restart(){
  await service.close();service=createLastStanding(options);
  for(const c of clients.values())await act(c,'subscribe');
 }
 for(const c of clients.values())await act(c,'subscribe');
 return {staff,a,b,kareli,vita,observer,act,state,error,answer,voice,messages,returned,advance:ms=>to(time+ms),
  to,untilDeadline:()=>to(state(staff).quiz.deadline),untilReveal:async()=>{
   while(!state(staff).quiz.closed)await to(alarm.at);
  },time:()=>time,writes:()=>writes,jump:t=>{time=t;},close:()=>service.close(),restart};
}

test('the lobby admits exactly the 14 active characters and opens only for Direction',async t=>{
 const f=await fixture();t.after(f.close);
 const {staff,a,b,kareli,vita,observer,act,error,state}=f;
 await act(a,'open');assert.match(error(a).message,/staff/);
 await act(staff,'open');assert.equal(state(a).phase,'lobby');
 assert.equal(state(a).capacity,14);assert.equal(state(a).players.length,0);
 for(const c of [kareli,vita,observer]){
  assert.equal(state(c).canJoin,false);
  await act(c,'join');assert.match(error(c).message,/activo|espectador/);
 }
 assert.equal(state(observer).staff,false);assert.equal(state(observer).watching,true);
 await act(staff,'fillBots');assert.deepEqual(state(a).players.map(p=>p.characterId),standingCast);
 assert(state(a).players.every(p=>p.bot&&p.points===0));
 await act(staff,'remove',{target:'bot-alice'});assert.equal(state(a).players.length,13);
 await act(staff,'fillUsers');assert.equal(state(b).players.filter(p=>!p.bot).length,2);
 await act(staff,'removeBots');assert.equal(state(a).players.length,2);
 assert(state(a).players.every(p=>!p.bot));
 await act(a,'start');assert.match(error(a).message,/staff/);
 await act(staff,'start');assert.equal(state(a).phase,'playing');assert.equal(state(a).quiz.stage,'intro');
 assert.equal(state(kareli).watching,true);assert.equal(state(kareli).canJoin,false);
 await act(observer,'start');assert.match(error(observer).message,/espectador/);
 await act(staff,'pause');assert.match(error(staff).message,/desconocida/);
 await act(staff,'cancel');assert.equal(state(a).phase,'cancelled');
 assert.equal(state(a).canReturn,true);
 await act(a,'return');assert.deepEqual(f.returned,['a']);assert.equal(state(a).canReturn,false);
});

test('the server drives 20 timed questions, cumulative rankings, a top seven cut and six eliminations',async t=>{
 const f=await fixture();t.after(f.close);
 const {staff,a,b,kareli,observer,act,error,state,answer,voice,messages}=f;
 await act(staff,'open');await act(staff,'fillUsers');await act(staff,'fillBots');await act(staff,'start');
 assert.equal(state(staff).players.length,14);
 assert.equal(voice[0].profile,'maria');assert.equal(voice[0].userId,'staff');
 const ids=new Set(),deadlines={choice:10000,boolean:10000,order:15000,match:15000};
 let totalA=0,totalB=0,previousDeadline;
 for(let block=0;block<5;block++){
  const beforeA=totalA,beforeB=totalB;
  assert.equal(state(a).quiz.stage,'intro');
  assert.equal(state(a).quiz.category,standingCategories[block].id);
  await f.untilDeadline();
  for(const [index,kind] of ['choice','boolean','order','match'].entries()){
   const quiz=state(a).quiz,q=quiz.question,expected=standingQuestions[q.id].answer;
   assert.equal(quiz.stage,'question');assert.equal(quiz.index,index);assert.equal(q.kind,kind);
   assert.equal(quiz.deadline-f.time(),deadlines[kind]);
   assert(!ids.has(q.id));ids.add(q.id);previousDeadline=quiz.deadline;
   assert.equal(quiz.correctAnswer,undefined);assert.equal(q.answer,undefined);
   await f.advance(350);
   if(block===0&&index===0){
    await answer(observer,expected);assert.equal(error(observer).action,'answer');assert.equal(error(observer).questionId,q.id);
    await answer(kareli,expected);assert.match(error(kareli).message,/reservada/);
   }
   if(index===2){
    assert.notDeepEqual(q.options.map(x=>x.id),expected,'the initial order must not show the solution');
    await answer(a,expected.slice(1));assert.match(error(a).message,/todos/);
   }
   if(index===3){
    await answer(a,{[q.left[0].id]:q.options[0].id});
    assert.match(error(a).message,/pares/);
   }
   await answer(a,expected);
   const fastPoints=deadlines[kind]===10000?982:988;
   const slowPoints=deadlines[kind]===10000?912:941;
   totalA+=fastPoints;
   assert.equal(state(b).quiz.submissions.a,'sent');
   assert.equal(state(b).quiz.own.submitted,false);
   assert.deepEqual(state(a).quiz.own.answer,expected);
   assert.equal(state(a).quiz.own.points,undefined);
   await answer(a,expected);assert.match(error(a).message,/confirmada/);
   assert.equal(state(a).quiz.correctAnswer,undefined);
   if(block===0&&index===1){
    await f.restart();
    assert.deepEqual(state(a).quiz.own.answer,expected);
    assert.equal(state(a).quiz.deadline,previousDeadline);
    await answer(a,expected);assert.match(error(a).message,/confirmada/);
   }
   if(index>0){await f.advance(1400);await answer(b,expected);totalB+=slowPoints;}
   if(block===0&&index===0){
    f.jump(previousDeadline);await answer(b,expected);assert.match(error(b).message,/abierta/);
    const wrong=q.options.find(({id})=>id!==expected).id;
    await answer(b,wrong,q.id,previousDeadline-1);
    assert.equal(state(b).quiz.own.answer,wrong);
   }
   await f.untilReveal();
   assert.equal(state(a).quiz.closed,true);assert.deepEqual(state(a).quiz.correctAnswer,expected);
   assert.equal(state(a).quiz.submissions.a,'correct');
   assert.equal(state(a).quiz.submissions.b,index>0?'correct':block===0?'wrong':'missing');
   assert.equal(state(a).quiz.own.points,fastPoints);
   assert.equal(state(b).quiz.own.points,index>0?slowPoints:0);
   await f.untilDeadline();
  }
  assert.equal(state(a).quiz.stage,'scores');
  assert.deepEqual(state(a).quiz.results.slice(0,2).map(r=>r.score),[totalA,totalB]);
  assert.deepEqual(state(a).quiz.results.slice(0,2).map(r=>r.roundScore),[totalA-beforeA,totalB-beforeB]);
  assert.equal(state(a).quiz.results.filter(r=>r.qualified).length,block===4?7:0);
  await f.untilDeadline();
 }
 assert.equal(ids.size,20);assert.equal(totalA,19700);assert.equal(totalB,13970);
 assert.equal(voice.filter(v=>v.profile==='bonju').length,4);
 assert.equal(state(a).quiz.stage,'fall');assert.equal(state(a).quiz.event.eliminated.length,7);
 assert.equal(state(a).players.filter(p=>p.eliminated).length,7);
 await f.untilDeadline();
 assert.equal(state(a).quiz.stage,'intro');assert.equal(state(a).quiz.phase,2);
 assert.equal(voice.at(-1).profile,'maria');
 await f.untilDeadline();
 assert.equal(state(a).quiz.choiceBy,'a');
 await act(b,'choose',{category:'math'});assert.match(error(b).message,/elección/);
 await act(a,'choose',{category:'math',revision:state(a).revision-1});assert.match(error(a).message,/cambió/);
 await act(observer,'chat',{text:'Veo las plataformas'});assert.equal(messages.get('b').at(-1).message.text,'Veo las plataformas');
 await act(staff,'announce',{text:'En sus marcas'});assert.equal(voice.at(-1).text,'En sus marcas');
 for(let cycle=1;cycle<=6;cycle++){
  assert.equal(state(a).quiz.cycle,cycle);
  await act(a,'choose',{category:'general'});
  const q=state(a).quiz.question;
  assert(!ids.has(q.id));ids.add(q.id);
  assert.equal(q.kind,cycle%2?'choice':'boolean');
  const expected=standingQuestions[q.id].answer;
  await f.advance(500);await answer(a,expected);
  if(!state(b).players.find(p=>p.id==='b').eliminated){
   await f.advance(900);await answer(b,expected);
  }
  await f.untilReveal();await f.untilDeadline();
  assert.equal(state(a).quiz.stage,'fall');
  assert.equal(state(a).quiz.event.eliminated.length,1);
  assert.equal(state(a).players.filter(p=>!p.eliminated).length,7-cycle);
  await f.untilDeadline();
 }
 assert.equal(state(a).winner,'a');assert.equal(state(a).phase,'finished');
 assert.equal(state(b).canReturn,true);assert.equal(state(observer).canReturn,false);
 await f.restart();
 await act(staff,'open');await act(staff,'fillBots');await act(staff,'start');
 for(let block=0;block<5;block++){
  await f.untilDeadline();
  for(const kind of ['choice','boolean','order','match']){
   const {question}=state(a).quiz;
   assert.equal(question.kind,kind);
   assert(!ids.has(question.id),'a new lobby must not expose previously used questions');
   ids.add(question.id);
   await f.untilReveal();await f.untilDeadline();
  }
  if(block<4)await f.untilDeadline();
 }
 assert.equal(ids.size,46);
});

test('the question bank has four disjoint qualifications and rejects exhaustion',()=>{
 const history=[];
 for(let game=0;game<4;game++){
  const quiz=createStandingQuiz(10000,history,14);
  const planned=quiz.rounds.flat();
  assert.equal(planned.length,20);
  assert(planned.every(id=>!history.includes(id)));
  assert(Object.values(quiz.finalPool).flat().every(id=>!history.includes(id)&&!planned.includes(id)));
  history.push(...planned);
 }
 assert.throws(()=>createStandingQuiz(10000,history,14),/ampliar el banco/);
});

test('questions advance promptly only once every player has confirmed',async t=>{
 const f=await fixture();t.after(f.close);
 const {staff,a,b,act,state,answer}=f;
 await act(staff,'open');await act(staff,'fillUsers');await act(staff,'start');await f.untilDeadline();
 const first=state(a).quiz;
 const correct=standingQuestions[first.question.id].answer;
 await f.advance(825);await answer(a,correct);
 await f.advance(1325);assert.equal(state(a).quiz.closed,false);
 await answer(b,correct);await f.untilReveal();
 assert.equal(f.time(),first.deadline-7850);
 assert(state(a).quiz.own.points>state(b).quiz.own.points);
});

test('every bank entry can be answered once and reveals the intended solution',()=>{
 for(const [id,question] of Object.entries(standingQuestions)){
  const player={id:'reviewer',points:0,totalMs:0};
  const other={id:'second',points:0,totalMs:0};
  const quiz=createStandingQuiz(0),state={phase:'playing',quiz,players:[player,other]};
  if(id.startsWith('final-')){
   quiz.phase=2;quiz.stage='choose';quiz.automaticAt=0;quiz.ranking=[player.id,other.id];
   for(const category of standingCategories)quiz.finalPool[category.id]=[];
   quiz.finalPool[id.split('-')[1]]=[id];
  }else quiz.rounds[0][0]=id;
  assert(advanceStandingQuiz(state,quiz.phase===1?quiz.deadline:0,()=>.99),id);
  assert.equal(quiz.question.id,id);
  answerStandingQuestion(state,player.id,id,question.answer,quiz.started+150);
  assert.throws(()=>answerStandingQuestion(state,player.id,id,question.answer,quiz.started+300),/confirmada/);
  assert(advanceStandingQuiz(state,quiz.deadline,()=>.5),id);
  assert.equal(quiz.closed,true);
  assert.equal(quiz.answers[player.id].correct,true);
  assert.equal(other.points,0);
 }
});

test('simultaneous answers are persisted together and duplicate submissions stay locked',async t=>{
 const f=await fixture();t.after(f.close);
 const {staff,a,b,act,state,answer,error}=f;
 await act(staff,'open');await act(staff,'fillUsers');await act(staff,'start');await f.untilDeadline();
 const key=standingQuestions[state(a).quiz.question.id].answer;
 const before=f.writes();
 await Promise.all([answer(a,key),answer(b,key),answer(a,key)]);
 assert.equal(f.writes()-before,1);
 assert.equal(state(a).quiz.own.submitted,true);
 assert.equal(state(b).quiz.own.submitted,true);
 assert.match(error(a).message,/confirmada/);
});
