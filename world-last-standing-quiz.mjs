import {standingCategories,standingQuestions,standingRoundPools,standingFinalPools} from './world-last-standing-questions.mjs';

const categoryLabels=Object.fromEntries(standingCategories.map(({id,label})=>[id,label]));
const finalists=7, revealMs=1400, scoresMs=5500, finalScoresMs=7500, fallMs=2200, chooseMs=8500;
const introText='Cada acierto vale de 500 a 1.000 puntos según su rapidez. Los errores valen cero. Los siete mejores pasan a la final.';
const finalIntro='Ahora, cada pregunta elimina a una persona. Respondan bien y rápido: entre quienes acierten, el último en responder puede caer. La primera categoría la elige quien lideró el marcador.';
const alive=state=>state.players.filter(p=>!p.eliminated);
const has=(object,key)=>Object.hasOwn(object,key);

function shuffle(items,random){
 const result=[...items];
 for(let index=result.length-1;index>0;index--){
  const swap=Math.min(index,Math.floor(random()*(index+1)));
  [result[index],result[swap]]=[result[swap],result[index]];
 }
 return result;
}

function isUniqueList(ids,options){
 return Array.isArray(ids)&&ids.length===options.length&&new Set(ids).size===options.length&&ids.every(id=>options.some(option=>option.id===id));
}

export function createStandingQuiz(now,history=[],participants=finalists){
 const used=new Set(history);
 const rounds=standingCategories.map(({id})=>standingRoundPools[id].map(pool=>pool.find(question=>!used.has(question))));
 const finalPool=Object.fromEntries(standingCategories.map(({id})=>[id,standingFinalPools[id].filter(question=>!used.has(question))]));
 const finalQuestions=Object.values(finalPool).reduce((total,pool)=>total+pool.length,0);
 if(rounds.some(round=>round.some(id=>!id))||finalQuestions<Math.min(finalists,participants)-1)
  throw Error('Hace falta ampliar el banco de preguntas para iniciar otra partida sin repetir.');
 return {phase:1,stage:'intro',block:0,index:0,deadline:now+9500,intro:{speaker:'María Villegas',text:introText},
  question:null,answers:{},bots:[],used:[],rounds,finalPool,scoring:'speed',roundPoints:{},cycle:0,choiceBy:null,event:null,ranking:null};
}

function ranking(state){
 return [...state.players].sort((a,b)=>b.points-a.points||a.totalMs-b.totalMs||state.players.indexOf(a)-state.players.indexOf(b));
}

function openQuestion(state,id,now,random){
 const quiz=state.quiz,question=standingQuestions[id];
 if(!question||quiz.used.includes(id))throw Error('No se pudo abrir una pregunta inédita.');
 const duration=question.kind==='choice'||question.kind==='boolean'?10000:15000;
 const options=question.kind==='boolean'?question.options:shuffle(question.options,random);
 if(question.kind==='order'&&options.every((option,i)=>option.id===question.answer[i]))options.push(options.shift());
 quiz.stage='question';
 quiz.question={id,options};
 quiz.answers={};
 quiz.closed=false;
 quiz.duration=duration;
 quiz.started=now;
 quiz.deadline=now+duration;
 quiz.used.push(id);
 quiz.intro=null;
 quiz.event=null;
 quiz.bots=alive(state).filter(p=>p.bot).map(p=>({
  id:p.id,at:now+Math.round(duration*(.24+random()*.69)),
  correct:random()<(quiz.phase===2?.76:.7)
 }));
}

function announce(quiz,now,speaker,text,length){
 quiz.stage='intro';
 quiz.intro={speaker,text};
 quiz.deadline=now+length;
 quiz.event=null;
}

function chooseStart(state,now){
 const quiz=state.quiz;
 quiz.stage='choose';quiz.cycle++;quiz.deadline=now+chooseMs;
 quiz.automaticAt=alive(state).find(p=>p.id===quiz.choiceBy)?.bot?now+2200:quiz.deadline;
 quiz.intro=null;quiz.event=null;quiz.category=null;
}

function availableFinal(quiz,category){
 return (quiz.finalPool?.[category]??standingFinalPools[category]).filter(id=>!quiz.used.includes(id));
}
function finalCategories(quiz){
 return standingCategories.filter(({id})=>availableFinal(quiz,id).length);
}
function roundQuestion(quiz){
 return quiz.rounds?.[quiz.block]?.[quiz.index]??standingRoundPools[standingCategories[quiz.block].id][quiz.index][0];
}

export function chooseStandingCategory(state,id,category,now,random,start=now){
 const {quiz}=state;
 if(quiz.stage!=='choose'||now>=quiz.deadline||quiz.choiceBy!==id||!alive(state).some(p=>p.id===id))throw Error('La elección de categoría ya no está disponible para ti.');
 if(!has(categoryLabels,category)||!availableFinal(quiz,category).length)throw Error('Elige una categoría con preguntas disponibles.');
 openFinalQuestion(state,category,start,random);
}

function openFinalQuestion(state,category,now,random){
 const quiz=state.quiz;
 const available=availableFinal(quiz,category);
 const preferredKind=quiz.cycle%2===1?'choice':'boolean';
 const id=available.find(id=>standingQuestions[id].kind===preferredKind)??available[0];
 if(!id)throw Error('No quedan preguntas en esta categoría.');
 quiz.category=category;
 openQuestion(state,id,now,random);
}

export function answerStandingQuestion(state,id,questionId,answer,time){
 const {quiz}=state;
 if(!alive(state).some(p=>p.id===id)||quiz.stage!=='question'||quiz.closed||quiz.question?.id!==questionId||time<quiz.started||time>=quiz.deadline)throw Error('La pregunta ya no está abierta para ti.');
 if(has(quiz.answers,id))throw Error('Tu respuesta ya está confirmada.');
 const question=standingQuestions[questionId];
 let correct;
 if(question.kind==='order'){
  if(!isUniqueList(answer,question.options))throw Error('Ordena todos los elementos antes de confirmar.');
  correct=answer.every((value,index)=>value===question.answer[index]);
 }else if(question.kind==='match'){
  if(!answer||typeof answer!=='object'||Array.isArray(answer)||Object.keys(answer).length!==question.left.length||
    !question.left.every(({id})=>has(answer,id))||!isUniqueList(question.left.map(({id})=>answer[id]),question.options))throw Error('Une todos los pares antes de confirmar.');
  correct=question.left.every(({id})=>answer[id]===question.answer[id]);
 }else{
  if(typeof answer!=='string'||!question.options.some(({id})=>id===answer))throw Error('Elige una de las opciones.');
  correct=answer===question.answer;
 }
 quiz.answers={...quiz.answers,[id]:{answer,time,correct}};
}

function botAnswer(question,correct){
 if(correct)return question.answer;
 if(question.kind==='order')return [...question.answer.slice(1),question.answer[0]];
 if(question.kind==='match'){
  const values=Object.values(question.answer);
  return Object.fromEntries(question.left.map(({id},i)=>[id,values[(i+1)%values.length]]));
 }
 return question.options.find(({id})=>id!==question.answer).id;
}

function questionClosesAt(state){
 const {quiz}=state;
 return Object.keys(quiz.answers).length===alive(state).length?Math.min(quiz.deadline,quiz.started+2000):quiz.deadline;
}

export function nextStandingQuizAt(state){
 const {quiz}=state;
 if(!quiz)return Infinity;
 if(quiz.stage==='choose')return quiz.automaticAt;
 if(quiz.stage==='question'&&!quiz.closed)return Math.min(questionClosesAt(state),...quiz.bots.map(bot=>bot.at));
 return quiz.deadline;
}

function drop(state,ids,now){
 const {quiz}=state;
 for(const player of state.players)if(ids.includes(player.id))player.eliminated=true;
 quiz.stage='fall';quiz.deadline=now+fallMs;quiz.event={id:quiz.phase+'-'+quiz.cycle,eliminated:ids,at:now};
}

function buildResults(state){
 const {quiz}=state,cut=quiz.phase===1&&quiz.block===4;
 return ranking(state).map((p,index)=>({id:p.id,name:p.name,score:p.points,rank:index+1,
  ...(quiz.scoring==='speed'?{roundScore:quiz.roundPoints[p.id]??0}:{}),
  ...(cut?{qualified:index<finalists}:{})}));
}

function resultOrder(state){
 const {quiz}=state;
 return alive(state).sort((a,b)=>{
  const left=quiz.answers[a.id],right=quiz.answers[b.id];
  return Number(right?.correct===true)-Number(left?.correct===true)||
   (left?.time??Infinity)-(right?.time??Infinity)||
   quiz.ranking.indexOf(a.id)-quiz.ranking.indexOf(b.id);
 });
}

// Called by the service's single queue. The state passed in becomes durable before it is sent.
export function advanceStandingQuiz(state,now,random){
 const quiz=state.quiz;
 if(nextStandingQuizAt(state)>now)return false;
 if(quiz.stage==='question'&&!quiz.closed){
  const due=quiz.bots.filter(bot=>bot.at<=now);
  for(const bot of due)answerStandingQuestion(state,bot.id,quiz.question.id,botAnswer(standingQuestions[quiz.question.id],bot.correct),bot.at);
  quiz.bots=quiz.bots.filter(bot=>bot.at>now);
  if(now>=questionClosesAt(state)){
   quiz.closed=true;quiz.deadline=now+revealMs;
   if(quiz.phase===1)for(const player of state.players){
    const answer=quiz.answers[player.id];
    if(!answer?.correct)continue;
    const elapsed=answer.time-quiz.started;
    const points=quiz.scoring==='speed'?500+Math.floor(500*(quiz.duration-elapsed)/quiz.duration):1;
    answer.points=points;
    player.points+=points;
    player.totalMs+=elapsed;
    if(quiz.scoring==='speed')quiz.roundPoints[player.id]=(quiz.roundPoints[player.id]??0)+points;
   }
  }
  return true;
 }
 if(quiz.stage==='question'){
  if(quiz.phase===2){
   const ranked=resultOrder(state);
   quiz.choiceBy=ranked[0].id;
   drop(state,[ranked.at(-1).id],now);
  }else if(quiz.index<3){
   quiz.index++;
   openQuestion(state,roundQuestion(quiz),now,random);
  }else{
   quiz.stage='scores';
   quiz.results=buildResults(state);
   quiz.deadline=now+(quiz.block===4?finalScoresMs:scoresMs);
  }
 }else if(quiz.stage==='scores'){
  if(quiz.block<4){
   quiz.block++;quiz.index=0;
   quiz.roundPoints={};
   announce(quiz,now,'Bonju','Siguiente categoría: '+standingCategories[quiz.block].label+'. Vamos con cuatro preguntas nuevas.',4200);
  }else{
   quiz.ranking=quiz.results.map(result=>result.id);
   quiz.choiceBy=quiz.ranking[0];
   drop(state,quiz.ranking.slice(finalists),now);
  }
 }else if(quiz.stage==='fall'){
  const remaining=alive(state);
  if(remaining.length===1){state.winner=remaining[0].id;return 'finished';}
  if(quiz.phase===1){
   quiz.phase=2;
   announce(quiz,now,'María Villegas',finalIntro,10500);
  }else chooseStart(state,now);
 }else if(quiz.stage==='choose'){
  const categories=finalCategories(quiz);
  const offset=Math.min(categories.length-1,Math.floor(random()*categories.length));
  openFinalQuestion(state,categories[offset].id,now,random);
 }else if(quiz.stage==='intro'){
  if(quiz.phase===2)chooseStart(state,now);
  else openQuestion(state,roundQuestion(quiz),now,random);
 }
 return true;
}

export function standingQuizView(state,self){
 const {quiz}=state;
 if(!quiz)return null;
 const viewingQuestion=quiz.stage==='question',question=viewingQuestion?standingQuestions[quiz.question?.id]:null;
 const category=quiz.phase===1?standingCategories[quiz.block].id:quiz.category;
 const player=state.players.find(p=>p.id===self&&!p.bot);
 const submitted=viewingQuestion&&has(quiz.answers,self);
 const publicQuiz={stage:quiz.stage,phase:quiz.phase,block:quiz.block,index:quiz.index,cycle:quiz.cycle,category,
  deadline:state.phase==='playing'?quiz.deadline:0,categoryName:categoryLabels[category],closed:!!(viewingQuestion&&quiz.closed),
  own:{eligible:!!player&&!player.eliminated&&state.phase==='playing',submitted,...(submitted?{answer:quiz.answers[self].answer}:{})}};
 if(quiz.stage==='intro')publicQuiz.intro=quiz.intro;
 if(quiz.stage==='scores')publicQuiz.results=quiz.results;
 if(quiz.stage==='fall')publicQuiz.event=quiz.event;
 if(quiz.stage==='choose')Object.assign(publicQuiz,{choiceBy:quiz.choiceBy,categories:finalCategories(quiz),duration:chooseMs});
 if(question){
  const {kind,prompt,left,answer}=question;
  publicQuiz.question={id:quiz.question.id,kind,prompt,options:quiz.question.options,...(left?{left}:{})};
  publicQuiz.duration=quiz.duration;
  publicQuiz.submissions=Object.fromEntries(alive(state).map(p=>{
   const a=quiz.answers[p.id];
   return [p.id,quiz.closed?a?(a.correct?'correct':'wrong'):'missing':a?'sent':'waiting'];
  }));
 if(quiz.closed){
  publicQuiz.correctAnswer=answer;
  if(quiz.phase===1&&quiz.scoring==='speed'&&player)publicQuiz.own.points=quiz.answers[self]?.points??0;
 }
 }
 return publicQuiz;
}
