import test from 'node:test';import assert from 'node:assert/strict';import {createProtocol,setProtocolPhase,applyProtocol,tickProtocol,protocolView,prepareProtocolDuel} from '../public/juegos/x-protocol/engine.mjs';import {advantageState,useProtocolAdvantage,voteTally,voteBudget} from '../public/juegos/x-protocol/advantages.mjs';import {SHELTER_PARTICIPANTS} from '../public/juegos/world-shelters.mjs';import {skullLayout} from '../public/juegos/x-protocol/skull-layout.mjs';
import {seatedActors} from '../public/juegos/x-protocol/scene-layout.mjs';import {protocolResults} from '../world-protocol-results.mjs';
function episode(){const s=createProtocol({now:0});s.roster=SHELTER_PARTICIPANTS.map((characterId,i)=>({id:'p'+i,characterId,name:'P'+i,seat:i,bot:false,connected:true}));s.ranking=s.roster.map((p,i)=>({id:p.id,rank:i+1}));s.winner='p0';s.nominees=['p17','p1'];s.nominationReasons={p17:'Peor del reto',p1:'Elegido por ganador'};s.vote={round:1,ballots:{},candidates:s.roster.filter(p=>!['p0','p1','p17'].includes(p.id)).map(p=>p.id),eligible:s.roster.filter(p=>!['p0','p1','p17'].includes(p.id)).map(p=>p.id),tally:{},tied:[]};return s;}
function advance(s,ms){for(let i=0;i<ms;i+=50)tickProtocol(s,s.at+50,{random:()=>.37});}
test('seating always paints back to front for every shuffled assignment',()=>{for(let n=0;n<100;n++){const s=episode();const seats=Array.from({length:18},(_,i)=>i).sort((a,b)=>Math.sin(a*173+n)-Math.sin(b*173+n));s.roster.forEach((p,i)=>p.seat=seats[i]);const drawn=seatedActors(s.roster);assert.equal(new Set(drawn.map(p=>p.p.id)).size,18);for(let i=1;i<drawn.length;i++)assert(drawn[i].a.y>=drawn[i-1].a.y);}});
test('result lists include only completions within twenty-four hours, not old matches saved again today',async()=>{const now=200000000,rank=episode().ranking,rows=[{id:'challenge-result:recent',state:JSON.stringify({kind:'protocol-result',created:now-1000,ranking:rank}),updated:now},{id:'challenge-result:old',state:JSON.stringify({kind:'protocol-result',created:now-86400001,ranking:rank}),updated:now},{id:'last-grip',state:JSON.stringify({id:'old-match',winner:'p0',roster:episode().roster,completedId:'old-match',completedAt:now-90000000}),updated:now}];const results=await protocolResults({all:async()=>rows},now);assert.deepEqual(results.map(p=>p.id),['challenge-result:recent']);});
test('advantage window finishes before the full ballot and all thirteen contestants can vote',()=>{
 const s=episode();s.roster=s.roster.slice(0,13);
 s.phase='WINNER_NOMINATION';s.nominees=['p12'];
 s.secret.advInventory=[{id:'one',owner:'p2',ref:'extra_votes'},{id:'two',owner:'p4',ref:'vote_shield'},{id:'three',owner:'p5',ref:'steal_vote'}];
 applyProtocol(s,{type:'nominate',target:'p1'},{actorId:s.winner});
 assert.equal(s.phase,'ADVANTAGE_WINDOW');
 assert.equal(s.advantages.window.next,'GROUP_VOTE');
 assert.throws(()=>applyProtocol(s,{type:'vote',target:'p3'},{actorId:'p0'}),/cerrada/);
 advance(s,5000);
 useProtocolAdvantage(s,'p2','extra_votes');
 useProtocolAdvantage(s,'p4','vote_shield',{target:'p3'});
 useProtocolAdvantage(s,'p5','steal_vote',{target:'p0'});
 for(const id of ['p2','p4','p5'])applyProtocol(s,{type:'advantage-pass'},{actorId:id});
 advance(s,2500);
 assert.equal(s.phase,'GROUP_VOTE');
 assert.equal(s.deadline-s.phaseAt,s.config.voteMs);
 assert.equal(voteBudget(s,'p0'),1);
 assert.equal(voteBudget(s,'p2'),2);
 assert.equal(voteBudget(s,'p5'),2);
 applyProtocol(s,{type:'vote',target:'p3'},{actorId:'p0'});
 s.secret.advInventory.push({id:'late',owner:'p1',ref:'extra_votes'});
 advance(s,12000);
 assert.equal(s.phase,'GROUP_VOTE');
 assert.throws(()=>useProtocolAdvantage(s,'p1','extra_votes'),/no se puede utilizar/);
 assert.equal(s.vote.ballots.p0,'p3');
 for(const p of s.roster.slice(1)){
  assert.equal(protocolView(s,{selfId:p.id}).canVote,true,p.id);
  applyProtocol(s,{type:'vote',target:p.id==='p3'?'p4':'p3'},{actorId:p.id});
 }
 assert.equal(Object.keys(s.vote.ballots).length,13);
 assert.equal(voteTally(s).p3,11);
 assert(!('liveTally' in protocolView(s,{staff:true})));
 assert('liveTally' in protocolView(s,{staff:true,maria:true}));
 advance(s,8000);
 assert.equal(s.phase,'THIRD_NOMINEE_CONFIRMATION');
 assert.equal(s.vote.tally.p3,11);
});
test('the tiebreak has its own advance notice and preserves ballots from the prior round',()=>{
 const s=episode();s.phase='THIRD_NOMINEE_CONFIRMATION';s.vote.tied=['p3','p4'];
 s.vote.ballots={p0:'p3',p1:'p4'};s.vote.tally={p3:1,p4:1};
 s.secret.advInventory=[{id:'one',owner:'p1',ref:'extra_votes'}];
 applyProtocol(s,{type:'revote'},{staff:true});
 assert.equal(s.phase,'ADVANTAGE_WINDOW');
 assert.equal(s.advantages.window.next,'TIEBREAKER_VOTE');
 applyProtocol(s,{type:'advantage-pass'},{actorId:'p1'});advance(s,50);
 assert.equal(s.phase,'TIEBREAKER_VOTE');
 assert.deepEqual(s.vote.candidates,['p3','p4']);
 assert.equal(s.deadline-s.phaseAt,s.config.voteMs);
 assert.deepEqual(s.events.find(e=>e.phase==='VOTE_ARCHIVE').ballots,{p0:'p3',p1:'p4'});
 advance(s,16000);
 applyProtocol(s,{type:'vote',target:'p3'},{actorId:'p1'});
 assert.equal(s.phase,'TIEBREAKER_VOTE');
});
test('a saved old mid-vote intermission resumes immediately and keeps votes already cast',()=>{
 const s=episode();s.phase='ADVANTAGE_WINDOW';s.deadline=20000;s.vote.ballots={p2:'p3'};
 advantageState(s).window={next:'GROUP_VOTE',middle:true,remaining:10000};
 advance(s,50);
 assert.equal(s.phase,'GROUP_VOTE');
 assert.deepEqual(s.vote.ballots,{p2:'p3'});
 assert.equal(s.deadline-s.phaseAt,s.config.voteMs);
 applyProtocol(s,{type:'vote',target:'p3'},{actorId:'p0'});
});
test('all-skull mode preserves the winner, grows to the entire eligible group, supports double picks and reveals only after everyone left',()=>{const s=episode();s.phase='THREE_NOMINEES_READY';s.nominees.push('p3');useProtocolAdvantage(s,'p4','all_skulls');assert(!s.nominees.includes(s.winner));advance(s,6000);assert.equal(s.phase,'LUCKY_SKULLS_ORDER');const first=s.skulls.order[0];useProtocolAdvantage(s,first,'double_skull');assert.equal(s.secret.skulls.length,18);assert.equal(new Set(s.secret.skulls).size,18);advance(s,6000);assert.equal(s.phase,'LUCKY_SKULLS_PICKING');let index=0;while(s.phase==='LUCKY_SKULLS_PICKING'){const id=s.skulls.order[s.skulls.turn],a=skullLayout(s.secret.skulls.length)[index];assert.throws(()=>applyProtocol(s,{type:'skull',index},{actorId:id}),/Acércate/);assert.throws(()=>applyProtocol(s,{type:'skull-walk',kind:'input',x:1,y:0},{actorId:s.winner}));s.skulls.positions[id]={...a.approach};applyProtocol(s,{type:'skull',index},{actorId:id});index++;if(s.phase==='LUCKY_SKULLS_PICKING')assert.equal(protocolView(s).skulls.pedestalValues,null);}assert.equal(s.phase,'LUCKY_SKULLS_REVEAL');assert.equal(s.skulls.turn,17);const values=s.skulls.order.map(id=>({id,n:Math.max(...(Array.isArray(s.skulls.picks[id])?s.skulls.picks[id]:[s.skulls.picks[id]]).map(i=>s.secret.skulls[i]))})).sort((a,b)=>a.n-b.n);assert.deepEqual(s.skulls.duelIds,values.slice(0,2).map(x=>x.id));assert.equal(s.skulls.safeIds.length,15);});
test('physical skull movement is restricted to the active turn and a tap walks to a reachable selection',()=>{const s=episode();s.nominees.push('p3');s.phase='THREE_NOMINEES_READY';advance(s,11000);const id=s.skulls.order[0],a=skullLayout(6)[0];assert.equal(s.phase,'LUCKY_SKULLS_PICKING');applyProtocol(s,{type:'skull-walk',kind:'target',...a.approach},{actorId:id});advance(s,2500);applyProtocol(s,{type:'skull',index:0},{actorId:id});assert.equal(s.skulls.turn,1);assert.equal(protocolView(s).skulls.pedestalValues,null);});
test('nominations can be replaced, real idols protect, fake idols do not, and private verdicts identify validity only to the service',()=>{for(const kind of ['cancel_nomination','idol_true','idol_false']){const s=episode();s.phase='THREE_NOMINEES_READY';s.nominees.push('p3');const result=useProtocolAdvantage(s,'p5',kind,{target:'p17'});assert.equal(s.nominees.includes('p17'),kind==='idol_false');assert.equal(s.nominees.length,3);assert(!s.nominees.includes(s.winner));if(kind.startsWith('idol'))assert.equal(result.staffResult.real,kind==='idol_true');assert(!JSON.stringify(protocolView(s,{selfId:'p6'})).includes('FALSO'));}});
test('retreat removes a player from voting and public ceremony, rank changes cannot steal victory, and spy replies remain private',()=>{const s=episode();s.phase='RESULTS_REVEAL';assert.throws(()=>useProtocolAdvantage(s,'p1','rank_up'));useProtocolAdvantage(s,'p4','rank_up');assert.equal(s.ranking[3].id,'p4');assert.equal(s.winner,'p0');s.phase='FIRST_NOMINEE';useProtocolAdvantage(s,'p3','exit_nomination');assert(!protocolView(s).roster.some(p=>p.id==='p3'));assert(!s.vote.candidates.includes('p3'));s.vote.ballots.p2=['p4'];s.phase='THIRD_NOMINEE_CONFIRMATION';const reply=useProtocolAdvantage(s,'p5','spy',{target:'p2'});assert(reply.privateResult.message.includes('P4'));assert.equal(protocolView(s,{selfId:'p6'}).advantage.reports.length,0);});
test('rule changes open a fresh vote and preserve the required three nominees',()=>{for(const kind of ['silence_winner','votes_only','select_nominees']){const s=episode();s.secret.advInventory=[{id:'i',owner:'p4',ref:kind}];setProtocolPhase(s,'FIRST_NOMINEE');assert.equal(s.phase,'ADVANTAGE_WINDOW');useProtocolAdvantage(s,'p4',kind,{targets:['p5','p6','p7']});s.secret.advInventory=[];advance(s,3000);assert.equal(s.phase,kind==='select_nominees'?'THREE_NOMINEES_READY':'GROUP_VOTE');if(kind==='select_nominees')assert.deepEqual(s.nominees,['p5','p6','p7']);else assert.equal(s.nominees.length,kind==='votes_only'?0:1);assert.equal(s.winner,'p0');}});
test('elimination cancellation has a real decision window; interview announces each response before the next question',()=>{const s=episode();s.nominees.push('p3');s.skulls.safe='p3';prepareProtocolDuel(s,()=>.2,'typing');s.duel.winner='p17';s.duel.loser='p1';s.secret.advInventory=[{id:'i',owner:'p2',ref:'cancel_elimination'}];setProtocolPhase(s,'DUEL_RESULT');assert.equal(s.phase,'ADVANTAGE_WINDOW');useProtocolAdvantage(s,'p2','cancel_elimination');s.secret.advInventory=[];advance(s,7000);assert.equal(s.phase,'EPISODE_END_CARD');assert.equal(s.advantages.eliminationCancelled,true);const t=episode();t.duel={loser:'p1',winner:'p17'};setProtocolPhase(t,'ELIMINATED_INTERVIEW');t.deadline=45000;applyProtocol(t,{type:'answer',text:'Gracias a todos'},{actorId:'p1'});assert.equal(t.interview.step,0);assert(t.speech.text.includes('Gracias a todos'));assert.throws(()=>applyProtocol(t,{type:'answer',text:'Otra'},{actorId:'p1'}));advance(t,14000);assert.equal(t.interview.step,1);applyProtocol(t,{type:'answer',target:'p5'},{actorId:'p1'});assert.equal(t.interview.step,1);assert(t.speech.text.includes('P5'));advance(t,14000);assert.equal(t.interview.step,2);});

test('ranking reveals from first to last in strict order; bets stay open for twenty seconds',()=>{const s=episode();s.nominees=[];s.phase='RESULTS_SELECTION';applyProtocol(s,{type:'results',source:{id:'last',name:'Last Grip',ranking:s.ranking}},{staff:true});for(let i=0;i<18;i++){advance(s,i?3300:50);assert.equal(s.revealed[i],'p'+i);assert.equal(protocolView(s).ranking.length,i+1);}const t=episode();t.nominees.push('p3');t.skulls.safe='p3';prepareProtocolDuel(t,()=>.2,'rope');advance(t,13500);assert.equal(t.phase,'BETTING_PHASE');assert.equal(t.deadline-t.phaseAt,20000);assert(t.speech.text.includes('veinte segundos'));advance(t,19000);assert.equal(t.phase,'BETTING_PHASE');advance(t,1000);assert.equal(t.phase,'DUEL_GUIDE');assert.throws(()=>applyProtocol(t,{type:'duel',kind:'pull'},{actorId:t.duel.ids[0]}));advance(t,20000);assert.equal(t.phase,'DUEL_COUNTDOWN');advance(t,5000);assert.equal(t.phase,'DUEL_ACTIVE');});
test('character grammar and shop framing preserve each original figure',async()=>{const {nomineeLabel,eliminatedLabel}=await import('../public/juegos/x-protocol/labels.mjs');assert.equal(nomineeLabel('ivy'),'NOMINADA');assert.equal(nomineeLabel('eduard'),'NOMINADO');assert.equal(eliminatedLabel('carmine'),'ELIMINADA');const {CHARACTER_FRAMING:f}=await import('../public/juegos/shop/character-framing.mjs');for(const id of ['arisalgado','pablo','luis','teseo']){assert(f[id].bounds[0]>0);assert(f[id].bounds[2]<f[id].width);}});
