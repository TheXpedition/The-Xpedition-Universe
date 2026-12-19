import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createGymCamila} from '../world-gym-camila.mjs';
import {GYM_CAST,STAGES,atHeight,beltBounds,botInput,hazardPosition,surfaceHeight,STEP,spawn,stepRunner} from '../public/juegos/gym-camila/course.mjs';
import {WORLD_CHALLENGE_CARDS} from '../public/juegos/world-challenge-cards.mjs';
import {GYM_ATLAS,GYM_MOTIONS,runnerMotion} from '../public/juegos/gym-camila/motion.mjs';
import sharp from 'sharp';

function setup(){
 const peers=new Map(),views=new Map(),frames=new Map(),errors=new Map();
 let time=10000,backup;
 const db={one:async sql=>sql.includes('world_contestants')?null:backup&&{state:backup},run:async(_sql,_id,data)=>{backup=data;}};
 const gym=createGymCamila({db,peers,autoTick:false,now:()=>time,canDirect:user=>user.id==='staff',canPlay:()=>true,
  beforeStart:async()=>{},send:(c,m)=>{
   if(m.type==='gym-state')views.set(c.user.id,m.game);
   if(m.type==='gym-frame')frames.set(c.user.id,m);
   if(m.type==='gym-error')errors.set(c.user.id,m.message);
  }});
 async function connect(id,characterId){
  const c={user:{id,name:id},characterId,ws:{readyState:1}};
  peers.set(id,c);
  await act(c,'subscribe');return c;
 }
 function act(c,action,m={}){
  return gym.handle(c,{type:'gym',gameId:views.get(c.user.id)?.id,action,...m});
 }
 function tick(){time+=1000*STEP;gym.tick(time);}
 return {gym,act,connect,tick,views,errors,frames,backup:()=>JSON.parse(backup)};
}

test('the common lobby is staff-only, excludes Leandro and fills bots only by request',async t=>{
 const f=setup();t.after(()=>f.gym.close());
 const [staff,a,viewer]=await Promise.all([f.connect('staff',null),f.connect('player','alice'),f.connect('viewer','leandro')]);
 assert.equal(WORLD_CHALLENGE_CARDS.find(c=>c.id==='gym-camila').lobby,'/juegos/gym-camila/');
 await f.act(a,'open');assert.match(f.errors.get('player'),/staff/);
 await f.act(staff,'open');assert.equal(f.views.get('player').players.length,0);
 assert.equal(f.views.get('viewer').canJoin,false);
 await f.act(viewer,'join');assert.match(f.errors.get('viewer'),/activo/);
 await f.act(staff,'fillBots');assert.deepEqual(f.views.get('staff').players.map(p=>p.characterId),GYM_CAST);
 await f.act(staff,'fillUsers');assert.equal(f.views.get('staff').players.filter(p=>!p.bot).length,1);
 await f.act(staff,'removeBots');assert.deepEqual(f.views.get('staff').players.map(p=>p.id),['player']);
 await f.act(staff,'start');assert.match(f.errors.get('staff'),/dos participantes/);
 await f.act(staff,'fillBots');await f.act(staff,'start');assert.equal(f.views.get('staff').phase,'playing');
 assert.equal(f.views.get('viewer').watching,true);
 await f.act(staff,'pause');const frozen=f.frames.get('staff').time;
 for(let i=0;i<60;i++)f.tick();
 assert.equal(f.frames.get('staff').time,frozen);
 await f.act(staff,'resume');for(let i=0;i<60;i++)f.tick();
 assert(f.frames.get('staff').time>frozen);
 await f.act(staff,'cancel');assert.equal(f.views.get('player').phase,'cancelled');
});

test('13 participant sessions race from the same start to the same finish and persist their complete times',async t=>{
 const f=setup();t.after(()=>f.gym.close());
 const staff=await f.connect('staff',null);
 const racers=await Promise.all(GYM_CAST.map(id=>f.connect(id,id)));
 await f.act(staff,'open');await f.act(staff,'fillUsers');await f.act(staff,'start');
 const roster=f.views.get('staff').players;
 assert.equal(roster.length,13);assert(roster.every(p=>!p.bot));
 assert(f.frames.get('staff').players.every(p=>p[1]===0&&p[2]===96&&p[3]===337));
 const drivers=roster.map(p=>({peer:racers.find(c=>c.user.id===p.id),runner:spawn()}));
 let raceTime=-5;
 for(let frame=1;frame<=30*725&&f.views.get('staff').phase==='playing';frame++){
  raceTime+=STEP;
  drivers.forEach(({peer,runner},i)=>{
   const input=botInput(runner,raceTime,i);
   f.act(peer,'motion',{seq:frame,...input});
   stepRunner(runner,input,raceTime);
  });
  f.tick();
 }
 assert.equal(f.views.get('staff').phase,'finished');
 const results=f.gym.results();
 assert.equal(results.length,13);
 assert(results.every(r=>r.completed&&r.stages===3&&r.time>=9*60&&r.time<12*60));
 assert.deepEqual(results.map(r=>r.time),results.map(r=>r.time).sort((a,b)=>a-b));
 assert.deepEqual(STAGES.map(s=>s.checkpoints.length),[16,16,16]);
 await f.gym.close();
 assert(f.backup().players.every(p=>p.runner.splits.length===3));
});

test('all thirteen athletes have individual frame sequences and react to jump, landing and finish',async()=>{
 const raw=spawn(),idle=runnerMotion(raw,0);
 const running=runnerMotion({...raw,vx:220},.05,idle);
 const takeoff=runnerMotion({...raw,vx:220,ground:null,vy:-400},.1,running);
 const descent=runnerMotion({...raw,vx:220,ground:null,vy:260},.9,takeoff);
 const landing=runnerMotion(raw,.96,descent);
 for(const [frame,phase] of [[idle,'idle'],[running,'run'],[takeoff,'jump'],[descent,'jump'],[landing,'land'],
  [runnerMotion({...raw,duck:true},1),'crouch'],[runnerMotion({...raw,finishedAt:3},4),'finish']]){
  const clip=GYM_MOTIONS[phase];
  assert.equal(frame.action,phase);
  assert(frame.index>=clip.first&&frame.index<clip.first+clip.count);
 }
 assert.notEqual(takeoff.index,descent.index);
 assert(landing.landedNow);
 for(const id of GYM_CAST){
  const asset=new URL('../public/juegos/gym-camila/art/motion/'+id+'.webp',import.meta.url);
  const sprite=sharp(fileURLToPath(asset));
  const {width,height,hasAlpha}=await sprite.metadata();
  const total=Object.values(GYM_MOTIONS).reduce((n,clip)=>n+clip.count,0);
  assert.equal(width,GYM_ATLAS.columns*GYM_ATLAS.width);
  assert.equal(height,Math.ceil(total/GYM_ATLAS.columns)*GYM_ATLAS.height);
  assert(hasAlpha,id);
 }
});

test('gantries require crouching, gates open on a timer and presses reset a runner caught underneath',()=>{
 const at=(stage,platform,x,time)=>({...spawn(),stage,x,y:atHeight(platform,time),ground:platform.id});
 const move=(runner,time,frames,controls)=>{
  for(let i=0;i<frames;i++)stepRunner(runner,{...controls,jump:controls.jump&&i===0},time+i*STEP);
 };
 const gantry=STAGES[0].hazards.find(h=>h.kind==='gantry');
 const stand=at(0,gantry.platform,gantry.x-86,0);
 move(stand,0,32,{dir:1,jump:true});
 assert(stand.x<gantry.x-gantry.w/2,'a jump cannot bypass the overhead beam');
 move(stand,1.1,58,{dir:1,duck:true});
 assert(stand.x>gantry.x+gantry.w/2);
 assert.equal(stand.duck,true);
 const gate=STAGES[1].hazards.find(h=>h.kind==='gate');
 const closedAt=Math.ceil(gate.phase/4.6)*4.6-gate.phase+.05;
 const waiting=at(1,gate.platform,gate.x-64,closedAt);
 move(waiting,closedAt,26,{dir:1,duck:true});
 assert(waiting.x<gate.x-gate.w/2,'a closed floodgate blocks even a crouched runner');
 move(waiting,closedAt+2,35,{dir:1});
 assert(waiting.x>gate.x+gate.w/2);
 const press=STAGES[2].hazards.find(h=>h.kind==='press');
 const pressAt=Math.ceil(press.phase/4.6)*4.6-press.phase+.08;
 const caught=at(2,press.platform,press.x,pressAt);
 stepRunner(caught,{},pressAt);
 assert.equal(caught.falls,1);
 assert.equal(caught.recovery,1.3);
});

test('the two conveyor directions move a stationary runner and the drum rolls along the platform',()=>{
 for(const direction of [-1,1]){
  const platform=STAGES[2].terrain.find(p=>p.belt===direction),[start,end]=beltBounds(platform),x=(start+end)/2;
  const runner={...spawn(),stage:2,x,y:platform.y,ground:platform.id};
  for(let frame=0;frame<15;frame++)stepRunner(runner,{},frame*STEP);
  assert.equal(Math.sign(runner.x-x),direction);
 }
 const drum=STAGES[0].hazards.find(h=>h.kind==='drum');
 const initial=hazardPosition(drum,0),rolled=hazardPosition(drum,1);
 assert.notEqual(initial.x,rolled.x);
 assert.notEqual(initial.angle,rolled.angle);
});

test('the race contains varied surfaces and decks with multiple separated obstacles',()=>{
 for(const stage of STAGES){
  const shapes=new Set(stage.terrain.map(deck=>deck.profile).filter(Boolean));
  assert(shapes.size>=3);
  assert(stage.hazards.length>=45);
  assert([...stage.hazardsByPlatform.values()].some(items=>items.length>1));
 }
 const stage=STAGES[0];
 const ramp=stage.terrain.find(p=>p.profile==='ramp'&&!stage.hazardsByPlatform.has(p.id));
 assert(ramp);
 const start=ramp.x+ramp.w*.21;
 const runner={...spawn(),x:start,y:surfaceHeight(ramp,0,start),ground:ramp.id};
 for(let index=0;index<12;index++){
  const time=index*STEP;
  stepRunner(runner,{dir:1},time);
  assert.equal(runner.ground,ramp.id);
  assert.equal(runner.y,surfaceHeight(ramp,time,runner.x));
 }
 assert(runner.y<surfaceHeight(ramp,0,start)-5,'running up an incline changes the real ground height');
 assert.equal(surfaceHeight(ramp,0,ramp.x),surfaceHeight(ramp,0,ramp.x+ramp.w));
});
