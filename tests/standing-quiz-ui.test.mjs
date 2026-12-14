import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {createStandingQuiz} from '../public/juegos/the-last-standing/quiz-ui.mjs';

const four=['a','b','c','d'].map(id=>({id,label:id.toUpperCase()}));

test('standing quiz locks a single answer, confirms order and matches, and keeps spectator controls out',()=>{
 const html=readFileSync(new URL('../public/juegos/the-last-standing/index.html',import.meta.url),'utf8');
 const dom=new JSDOM(html,{pretendToBeVisual:true,url:'https://world.example/'});
 dom.window.matchMedia=()=>({matches:true});
 const previous=globalThis.document;
 const document=globalThis.document=dom.window.document,root=document.querySelector('#quiz'),clock=document.querySelector('#quiz-clock');
 const sent=[];
 let time=100000;
 const view=createStandingQuiz({root,clock,compactClock:document.querySelector('#quiz-clock-compact'),
  round:document.querySelector('#quiz-round'),serverNow:()=>time,send:(action,fields)=>sent.push({action,...fields})});
 const player={id:'human',name:'Alice',eliminated:false};
 const make=(question,privateState={},self='human')=>({
  id:'game',self,players:[player],staff:false,quiz:{
   phase:1,stage:'question',block:0,index:0,categoryName:'Cultura general',question,
   own:{eligible:self==='human',...privateState},deadline:110000,duration:10000
  }
 });
 const tap=selector=>{const target=root.querySelector(selector);assert(target,selector);target.click();};
 try{
  const choice={id:'ab',kind:'choice',prompt:'¿Cuál?',options:four};
  view.update(make(choice));
  assert.equal(clock.querySelector('strong').textContent,'00:10');
  tap('button[data-focus=a]');tap('button[data-focus=b]');
  assert.deepEqual(sent,[{action:'answer',questionId:'ab',answer:'a'}]);
  view.update(make(choice,{submitted:true,answer:'a'}));
  assert.equal(root.querySelectorAll('button').length,0);
  assert.match(root.textContent,/registrada/);
  assert(root.querySelector('[data-selected=true]'));

  const boolean={id:'tf',kind:'boolean',prompt:'¿Es cierto?',options:[{id:'t',label:'Verdadero'},{id:'f',label:'Falso'}]};
  view.update(make(boolean));
  tap('button[data-focus=t]');tap('button[data-focus=f]');
  assert.deepEqual(sent.at(-1),{action:'answer',questionId:'tf',answer:'t'});
  view.onError('Vuelve a enviar','chat');
  assert.equal(root.querySelector('button[data-focus=f]').disabled,true);
  view.onError('Vuelve a enviar','answer');
  assert.equal(root.querySelector('button[data-focus=f]').disabled,false);

  view.update(make({id:'order',kind:'order',prompt:'Ordena las opciones',options:four}));
  tap('button[data-focus="a:down"]');tap('button[data-focus="b:down"]');
  tap('button[data-focus=confirm]');tap('button[data-focus=confirm]');
  assert.deepEqual(sent.at(-1),{action:'answer',questionId:'order',answer:['a','b','c','d']});

  const match={id:'links',kind:'match',prompt:'Une los pares',options:four,left:four.map(o=>({...o,id:'l'+o.id}))};
  view.update(make(match));
  assert.equal(root.querySelector('button[data-focus=confirm]').disabled,true);
  tap('button[data-focus="left:la"]');tap('button[data-focus="right:a"]');
  tap('button[data-focus="left:lb"]');tap('button[data-focus="right:a"]');
  assert.equal(root.querySelectorAll('[data-linked=true]').length,2,'a reused answer unpairs its previous row');
  tap('button[data-focus="left:la"]');tap('button[data-focus="right:b"]');
  tap('button[data-focus="left:lc"]');tap('button[data-focus="right:c"]');
  tap('button[data-focus="left:ld"]');tap('button[data-focus="right:d"]');
  tap('button[data-focus=confirm]');
  assert.deepEqual(sent.at(-1),{action:'answer',questionId:'links',answer:{lb:'a',la:'b',lc:'c',ld:'d'}});

  view.update(make(match,{},'observer'));
  assert.equal(root.querySelectorAll('button').length,0);
  const choose={id:'game',self:'observer',players:[player],quiz:{stage:'choose',phase:2,deadline:110000,duration:10000,choiceBy:'human',categories:[{id:'math',label:'Matemáticas'}]}};
  view.update(choose);
  assert.equal(root.querySelectorAll('button').length,0);
  view.update({...choose,self:'human'});
  tap('button[data-focus=math]');
  assert.deepEqual(sent.at(-1),{action:'choose',category:'math'});

  time=110000;
  view.update(make(choice));
  assert.equal(root.querySelector('button[data-focus=a]').disabled,true);
  assert.equal(clock.querySelector('strong').textContent,'00:00');
 }finally{
  view.destroy();
  dom.window.close();globalThis.document=previous;
 }
});
