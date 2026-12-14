const formatNames={
 choice:'Opción múltiple',boolean:'Verdadero o falso',order:'Ordena la secuencia',match:'Une los pares'
};
const pairColors=['#ebad65','#77d1d2','#e49cb8','#b5ce86'];
const asset=(path)=>new URL('../'+path,import.meta.url).href;
const svgNamespace='http://www.w3.org/2000/svg';
const formatPoints=new Intl.NumberFormat('es-CO');

function node(tag,style,text){
 const el=document.createElement(tag);
 if(style)el.className=style;
 if(text!==undefined)el.textContent=text;
 return el;
}
function button(style,text,act,key){
 const el=node('button',style,text);
 el.type='button';
 el.addEventListener('click',act);
 if(key!==undefined)el.dataset.focus=key;
 return el;
}
function presenter(name){
 const bonju=name==='Bonju';
 const frame=node('span','quiz-presenter',bonju?'B':'M'),image=node('img');
 image.alt='';
 image.src=asset(bonju?'art/bonju.webp':'cast-apocalypse/maria-villegas-portrait.webp');
 image.addEventListener('load',()=>frame.replaceChildren(image),{once:true});
 return frame;
}

export function createStandingQuiz({root,clock,compactClock,round,send,serverNow=Date.now}){
 root.classList.add('standing-quiz');
 clock.classList.add('quiz-clock');
 clock.setAttribute('role','timer');
 clock.setAttribute('aria-label','Tiempo disponible');
 const clockValue=clock.querySelector('.quiz-clock-value'),fill=clock.querySelector('.quiz-dial-fill');
 const view=root.ownerDocument.defaultView;
 const reduced=view.matchMedia('(prefers-reduced-motion: reduce)');

 let game,quiz,key,frameKey,timer,dial,clockDeadline,matchObserver,controls=[];
 let connected=false,pending=false,sending=null,draftAnswer,error='',status;
 let order=[],pairs=new Map(),selectedLeft=null,expired=false;
 const eligible=()=>!game.staff&&(quiz.own?.eligible??game.players.some(p=>p.id===game.self&&!p.eliminated));
 const confirmed=()=>quiz.own?.submitted===true;
 const active=()=>eligible()&&!quiz.closed&&!confirmed()&&!expired&&connected&&!pending&&!sending;
 const isTurn=()=>eligible()&&quiz.choiceBy===game.self;

 function addControl(el,locked=()=>false){
  controls.push({el,locked});
  return el;
 }
 function message(){
  if(error)return error;
  if(quiz.stage==='choose')return sending?'Enviando categoría…':!connected&&isTurn()?'Conexión interrumpida.':'';
  if(quiz.closed){
   const result=quiz.submissions?.[game.self];
   const label=result==='correct'?'Respuesta correcta':result==='wrong'?'Respuesta incorrecta':
    result==='missing'&&eligible()?'Sin respuesta confirmada':'';
   const points=quiz.own?.points;
   return label&&(Number.isFinite(points)?label+' · +'+formatPoints.format(points)+' puntos':label+'.');
  }
  if(confirmed())return 'Respuesta registrada.';
  if(sending)return 'Enviando respuesta…';
  if(expired&&eligible())return 'Tiempo agotado.';
  if(!connected&&eligible())return 'Conexión interrumpida.';
  return '';
 }
 function refreshControls(){
  const disabled=quiz.stage==='choose'?!connected||pending||!!sending||expired:!active();
  for(const {el,locked} of controls){
   const next=disabled||!!locked();
   if(el.disabled!==next)el.disabled=next;
  }
  if(status){
   const text=message();
   if(status.textContent!==text)status.textContent=text;
   const result=quiz.closed?quiz.submissions?.[game.self]:confirmed()?'sent':sending?'sending':'';
   if(status.dataset.state!==result)status.dataset.state=result??'';
   status.hidden=!text;
  }
 }
 function commit(action,fields){
  if((action==='answer'&&!active())||(action==='choose'&&(!isTurn()||!connected||pending||sending||expired)))return;
  if(quiz.deadline&&serverNow()>=quiz.deadline){paintClock();return;}
  error='';
  sending=action;
  draftAnswer=fields.answer;
  if(typeof draftAnswer==='string')for(const option of root.querySelectorAll('button.quiz-option')){
   if(option.dataset.focus===draftAnswer)option.dataset.selected='true';
   else delete option.dataset.selected;
  }
  refreshControls();
  if(send(action,fields)===false){sending=null;draftAnswer=undefined;refreshControls();}
 }
 const submit=answer=>commit('answer',{questionId:quiz.question.id,answer});

 function updateBoard(target){
  const list=Array.isArray(quiz.results)?quiz.results:[];
  const cut=list.some(p=>typeof p.qualified==='boolean')&&quiz.phase===1;
  const heading=node('h2','quiz-title',quiz.phase===2?'Resultado final':cut?'Clasificación final':'Puntaje acumulado');
  const hasRound=list.some(p=>Number.isFinite(p.roundScore));
  const lead=node('div','quiz-board-lead');
  lead.append(node('span','quiz-board-stage',quiz.phase===1?'Ronda '+(quiz.block+1)+' de 5':'The Last Standing'));
  lead.append(heading,node('p','quiz-note',cut?'Los siete primeros pasan a la fase de velocidad.':
   quiz.phase===1?'Después de '+(quiz.categoryName||'esta ronda')+'.':'Clasificación de la partida.'));
  target.classList.add('quiz-scorecard');
  target.append(lead);
  const scroll=node('div','quiz-board-scroll');scroll.tabIndex=0;
  scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Clasificación de participantes');
  const table=node('table','quiz-board'),head=node('thead'),headRow=node('tr'),body=node('tbody');
  headRow.append(...['Lugar','Participante',...(hasRound?['Ronda']:[]),'Total'].map(label=>{
   const cell=node('th',undefined,label);cell.scope='col';return cell;
  }));
  head.append(headRow);
  const players=new Map(game.players.map(player=>[player.id,player]));
  for(const p of list){
   const row=node('tr',cut?(p.qualified?'quiz-qualified':'quiz-out'):'');
   if(p.id===game.self)row.dataset.self='true';
   if(p.rank<=3)row.dataset.rank=p.rank;
   const name=node('td','quiz-board-name'),person=node('span','quiz-board-person');
   const characterId=players.get(p.id)?.characterId;
   if(characterId){
    const portrait=node('img','quiz-board-portrait');
    portrait.alt='';
    portrait.src=asset(['luciano','nacho'].includes(characterId)
     ?'cast-apocalypse/'+characterId+'-portrait-f4e4bc.webp'
     :'x-protocol/art/portraits/'+characterId+'-face.webp');
    person.append(portrait);
   }
   person.append(node('span',undefined,p.name));
   if(cut&&p.qualified)person.append(node('small','quiz-pass','Clasifica'));
   name.append(person);
   row.append(node('td','quiz-rank',p.rank),name);
   if(hasRound)row.append(node('td','quiz-round-points','+'+formatPoints.format(p.roundScore??0)));
   row.append(node('td','quiz-points',formatPoints.format(p.score)));
   body.append(row);
  }
  table.append(head,body);scroll.append(table);target.append(scroll);
 }
 function renderIntro(target){
  const speaker=quiz.intro?.speaker||'María Villegas';
  const copy=node('div','quiz-intro-copy');
  copy.append(node('h2','quiz-title',speaker),node('p','quiz-intro-text',quiz.intro?.text||''));
  target.classList.add('quiz-intro');
  target.append(presenter(speaker),copy);
 }
 function renderChoose(target){
  const chooser=game.players.find(p=>p.id===quiz.choiceBy);
  const mine=isTurn();
  target.append(node('h2','quiz-title',mine?'Elige la próxima categoría':'Próxima categoría'));
  if(!mine){
   target.append(node('p','quiz-note',chooser?chooser.name+' elige la categoría.':'Preparando la próxima pregunta.'));
   return;
  }
  const options=node('div','quiz-categories');
  for(const option of quiz.categories??[]){
   options.append(addControl(button('quiz-category',option.label,()=>commit('choose',{category:option.id}),option.id)));
  }
  target.append(options);
 }
 function focusControl(key,alternate){
  const items=[...root.querySelectorAll('[data-focus]')].filter(el=>!el.disabled);
  const focus=items.find(el=>el.dataset.focus===key)??items.find(el=>el.dataset.focus===alternate);
  focus?.focus({preventScroll:true});
 }
 function renderChoice(target,q,interactive){
  const options=node('div','quiz-answers'+(q.kind==='boolean'?' quiz-answers-boolean':''));
  const own=quiz.own?.answer??draftAnswer;
  for(const [i,option] of q.options.entries()){
   const response=interactive?addControl(button('quiz-option','',()=>submit(option.id),option.id)):node('div','quiz-option');
   if(option.id===own)response.dataset.selected='true';
   if(quiz.closed&&option.id===quiz.correctAnswer)response.dataset.correct='true';
   if(quiz.closed&&option.id===own&&option.id!==quiz.correctAnswer)response.dataset.wrong='true';
   const token=node('span','quiz-token',q.kind==='choice'?String.fromCharCode(65+i):option.id==='true'?'✓':'×');
   token.setAttribute('aria-hidden','true');
   response.append(token);
   response.append(node('span','quiz-option-label',option.label));
   if(response.dataset.correct)response.append(node('span','quiz-option-result','✓'));
   if(response.dataset.wrong)response.append(node('span','quiz-option-result','×'));
   options.append(response);
  }
  target.append(options);
 }
 function renderOrder(target,q,interactive){
  const options=new Map(q.options.map(o=>[o.id,o]));
  const display=quiz.closed&&Array.isArray(quiz.correctAnswer)?quiz.correctAnswer:
   Array.isArray(quiz.own?.answer)?quiz.own.answer:order;
  if(interactive)target.append(node('p','quiz-note','Usa las flechas para mover cada opción. Confirma el orden completo.'));
  else if(quiz.closed)target.append(node('p','quiz-note','Orden correcto'));
  const list=node('ol','quiz-order');
  const rows=new Map();
  function applyOrder(next){
   const previous=reduced.matches?null:new Map([...rows].map(([id,row])=>[id,row.getBoundingClientRect()]));
   order=next;
   for(const [index,id] of order.entries()){
    const row=rows.get(id);
    row.firstElementChild.textContent=index+1;
    if(list.children[index]!==row)list.insertBefore(row,list.children[index]??null);
   }
   refreshControls();
   if(previous)for(const [id,row] of rows){
    const before=previous.get(id),after=row.getBoundingClientRect();
    const x=before.left-after.left,y=before.top-after.top;
    if(x||y)row.querySelector('.quiz-order-label').animate([{transform:`translate(${x}px,${y}px)`},{transform:'none'}],
     {duration:175,easing:'cubic-bezier(.2,.75,.3,1)'});
   }
  }
  for(const [i,id] of display.entries()){
   const option=options.get(id);
   if(!option)continue;
   const row=node('li','quiz-order-row');
   rows.set(id,row);
   row.append(node('span','quiz-token',i+1),node('span','quiz-order-label',option.label));
   if(interactive){
    const arrows=node('div','quiz-order-arrows');
    for(const [offset,label,word,suffix] of [[-1,'↑','Subir','up'],[1,'↓','Bajar','down']]){
     const key=id+':'+suffix;
     const arrow=addControl(button('quiz-arrow',label,()=>{
      if(!active())return;
      const at=order.indexOf(id),to=at+offset;
      if(to<0||to>=order.length)return;
      const next=[...order];
      [next[at],next[to]]=[next[to],next[at]];
      applyOrder(next);
      focusControl(key,id+':'+(offset<0?'down':'up'));
     },key),()=>{const to=order.indexOf(id)+offset;return to<0||to>=order.length;});
     arrow.setAttribute('aria-label',word+' '+option.label);
     arrows.append(arrow);
    }
    row.append(arrows);
   }
   list.append(row);
  }
  target.append(list);
  if(interactive)target.append(editActions(()=>submit([...order]),()=>applyOrder(q.options.map(o=>o.id))));
 }
 function editActions(confirm,clear,locked=()=>false){
  const group=node('div','quiz-actions');
  group.append(addControl(button('quiz-clear','Restablecer',clear,'clear')),
   addControl(button('quiz-confirm','Confirmar',confirm,'confirm'),locked));
  return group;
 }

 function drawLinks(svg,grid,left,right,links,colors,paths){
  const rect=grid.getBoundingClientRect();
  if(!rect.height||!rect.width)return;
  for(const [id,path] of paths)if(links.get(id)!==path.dataset.target){
   path.remove();paths.delete(id);
  }
  for(const [leftId,rightId] of links){
   const a=left.get(leftId)?.getBoundingClientRect(),b=right.get(rightId)?.getBoundingClientRect();
   if(!a||!b)continue;
   const x=a.right-rect.left-1,y=a.top-rect.top+a.height/2,end=b.left-rect.left+1,by=b.top-rect.top+b.height/2;
   if(end<=x)continue;
   const middle=(x+end)/2;
   let path=paths.get(leftId);
   if(!path){
    path=document.createElementNS(svgNamespace,'path');
    path.setAttribute('pathLength','1');
    path.setAttribute('stroke',colors.get(leftId));
    path.dataset.target=rightId;
    svg.append(path);paths.set(leftId,path);
   }
   path.setAttribute('d',`M ${x} ${y} C ${middle} ${y}, ${middle} ${by}, ${end} ${by}`);
  }
 }
 function renderMatch(target,q,interactive){
  if(interactive)target.append(node('p','quiz-note','Toca un elemento de la izquierda y su par a la derecha. Confirma todos los pares.'));
  else if(quiz.closed)target.append(node('p','quiz-note','Pares correctos'));
  const linkData=quiz.closed?quiz.correctAnswer:quiz.own?.answer;
  const links=linkData&&typeof linkData==='object'?new Map(Object.entries(linkData)):interactive?pairs:new Map();
  const grid=node('div','quiz-match'),svg=document.createElementNS(svgNamespace,'svg');
  svg.setAttribute('class','quiz-match-lines');
  svg.setAttribute('aria-hidden','true');
  const leftColumn=node('div','quiz-match-side'),rightColumn=node('div','quiz-match-side');
  const left=new Map(),right=new Map(),colors=new Map(),paths=new Map();
  function updatePairs(){
   const owners=new Map([...links].map(([l,r])=>[r,l]));
   for(const [id,tile] of left){
    tile.dataset.linked=String(links.has(id));
    tile.dataset.selected=String(selectedLeft===id);
    if(interactive)tile.setAttribute('aria-pressed',String(selectedLeft===id));
   }
   for(const [id,tile] of right){
    const owner=owners.get(id);
    tile.dataset.linked=String(owner!==undefined);
    if(owner!==undefined)tile.style.setProperty('--pair',colors.get(owner));
   }
   refreshControls();
   drawLinks(svg,grid,left,right,links,colors,paths);
  }
  for(const [i,o] of (q.left??[]).entries()){
   const key='left:'+o.id;
   const tile=interactive?addControl(button('quiz-match-tile','',()=>{
    if(!active())return;
    selectedLeft=selectedLeft===o.id?null:o.id;updatePairs();
   },key)):node('div','quiz-match-tile');
   const color=pairColors[i%pairColors.length];colors.set(o.id,color);
   tile.style.setProperty('--pair',color);
   tile.append(node('span','quiz-token',i+1),node('span','quiz-match-label',o.label));
   left.set(o.id,tile);leftColumn.append(tile);
  }
  for(const [i,o] of q.options.entries()){
   const key='right:'+o.id;
   const tile=interactive?addControl(button('quiz-match-tile','',()=>{
    if(!active()||selectedLeft===null)return;
    for(const [l,r] of pairs)if(r===o.id)pairs.delete(l);
    pairs.set(selectedLeft,o.id);selectedLeft=null;
    const next=(q.left??[]).find(l=>!pairs.has(l.id));
    updatePairs();focusControl(next?'left:'+next.id:'confirm');
   },key),()=>selectedLeft===null):node('div','quiz-match-tile');
   tile.append(node('span','quiz-token',String.fromCharCode(65+i)),node('span','quiz-match-label',o.label));
   right.set(o.id,tile);rightColumn.append(tile);
  }
  grid.append(leftColumn,svg,rightColumn);target.append(grid);
  if(interactive){
   target.append(editActions(()=>submit(Object.fromEntries(pairs)),()=>{
    pairs.clear();selectedLeft=null;updatePairs();
   },()=>pairs.size!==(q.left??[]).length));
  }
  updatePairs();
  if(view.ResizeObserver){matchObserver=new view.ResizeObserver(()=>drawLinks(svg,grid,left,right,links,colors,paths));matchObserver.observe(grid);}
 }
 function renderQuestion(target){
  const q=quiz.question;
  if(!q)return;
  const context=quiz.phase===1?'Pregunta '+(quiz.index+1)+' de 4':'Final · Pregunta '+quiz.cycle;
  const lead=node('div','quiz-question-lead'),answers=node('div','quiz-question-controls');
  const progress=node('p','quiz-progress',context);
  if(quiz.phase===1)progress.dataset.round='Ronda '+(quiz.block+1)+' · ';
  lead.append(progress,
   node('span','quiz-kicker',formatNames[q.kind]??'Pregunta'),node('h2','quiz-prompt',q.prompt));
  target.classList.add('quiz-question');
  target.append(lead,answers);
  const interactive=eligible()&&!quiz.closed&&!confirmed();
  if(q.kind==='order')renderOrder(answers,q,interactive);
  else if(q.kind==='match')renderMatch(answers,q,interactive);
  else renderChoice(answers,q,interactive);
  return answers;
 }
 function disposeDraw(){
  if(matchObserver){matchObserver.disconnect();matchObserver=null;}
 }
 function render(motion){
  disposeDraw();
  root.replaceChildren();controls=[];status=null;
  if(!quiz)return;
  const card=node('div','quiz-card');
  if(motion)card.dataset.motion=motion;
  let statusTarget=card;
  root.append(card);
  if(quiz.stage==='intro')renderIntro(card);
  else if(quiz.stage==='scores')updateBoard(card);
  else if(quiz.stage==='choose')renderChoose(card);
  else if(quiz.stage==='question')statusTarget=renderQuestion(card)??card;
  else if(quiz.stage==='fall'){
   const dropped=(quiz.event?.eliminated??[]).map(id=>game.players.find(p=>p.id===id)?.name).filter(Boolean);
   if(dropped.length){
    const text=dropped.length===1?dropped[0]+' cayó al agua.':dropped.length+' concursantes cayeron al agua.';
    card.append(node('p','quiz-fall-label',text));
   }
  }
  if(quiz.stage==='question'||quiz.stage==='choose'){
   status=node('p','quiz-response');
   status.setAttribute('role','status');statusTarget.append(status);
  }
  refreshControls();
 }
 function paintClock(){
  clearTimeout(timer);
  const timed=quiz?.deadline>0&&!quiz.closed&&['question','choose'].includes(quiz.stage);
  clock.hidden=compactClock.hidden=!timed;
  if(!timed){dial?.cancel();clockDeadline=null;return;}
  const remaining=Math.max(0,quiz.deadline-serverNow()),nextExpired=remaining===0;
  const formatted='00:'+String(Math.ceil(remaining/1000)).padStart(2,'0');
  if(clockValue.textContent!==formatted)clockValue.textContent=compactClock.textContent=formatted;
  const urgent=String(remaining<=3000);
  if(clock.dataset.urgent!==urgent)clock.dataset.urgent=compactClock.dataset.urgent=urgent;
  const offset=100*(1-Math.min(1,remaining/Math.max(1,quiz.duration||remaining)));
  if(reduced.matches||typeof fill.animate!=='function'){
   fill.style.strokeDashoffset=String(offset);
  }else if(clockDeadline!==quiz.deadline){
   dial?.cancel();
   dial=fill.animate([{strokeDashoffset:offset},{strokeDashoffset:100}],{duration:remaining,fill:'forwards'});
   clockDeadline=quiz.deadline;
  }
  if(expired!==nextExpired){expired=nextExpired;refreshControls();}
  if(!nextExpired)timer=setTimeout(paintClock,Math.max(16,(remaining%1000||1000)+5));
 }
 function update(next,connection={}){
  game=next;
  quiz=next.quiz;
  connected=connection.connected!==false;pending=connection.pending===true;
  root.hidden=!quiz;
  root.dataset.stage=quiz?.stage??'';
  root.dataset.kind=quiz?.question?.kind??'';
  round.hidden=!quiz;
  if(root.hidden){disposeDraw();paintClock();root.replaceChildren();key=null;frameKey=null;return;}
  const roundLabel=quiz.phase===1?'Ronda '+(quiz.block+1)+'/5':'Final';
  const category=quiz.categoryName??'Velocidad';
  if(round.firstElementChild.textContent!==roundLabel)round.firstElementChild.textContent=roundLabel;
  if(round.lastElementChild.textContent!==category)round.lastElementChild.textContent=category;
  const nextKey=JSON.stringify([game.id,quiz.phase,quiz.stage,quiz.block,quiz.index,quiz.cycle,quiz.question?.id,quiz.choiceBy]);
  const entering=nextKey!==key;
  if(entering){
   key=nextKey;
   order=quiz.question?.options.map(o=>o.id)??[];pairs=new Map();selectedLeft=null;sending=null;draftAnswer=undefined;error='';expired=false;
  }
  if(connection.resynced&&sending&&!confirmed())frameKey=null;
  if(!connected||confirmed()||quiz.closed||connection.resynced){sending=null;draftAnswer=undefined;}
  const nextFrame=JSON.stringify([key,quiz.closed,quiz.own?.answer,quiz.intro,quiz.results,quiz.event,eligible()]);
  if(nextFrame!==frameKey){frameKey=nextFrame;render(entering?'enter':quiz.closed?'reveal':null);}
  paintClock();
  refreshControls();
 }
 function onError(message,action){
  if(!sending||(action&&action!==sending))return;
  sending=null;draftAnswer=undefined;error=message;
  for(const option of root.querySelectorAll('button.quiz-option'))delete option.dataset.selected;
  refreshControls();
 }
 return {update,onError,destroy(){disposeDraw();clearTimeout(timer);dial?.cancel();root.replaceChildren();}};
}
