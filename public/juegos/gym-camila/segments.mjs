export const SECTION_DETAILS={
 chase:['La gran persecución','Corre, salta los cortes y agáchate antes de las vigas.'],
 ropes:['Cuerdas oscilantes','Salta hacia la cuerda, balancéate y pulsa saltar para soltarte.'],
 bridge:['Puente colapsable','Salta los tablones que se desprenden.'],
 escape:['Escape vertical','Sube con ↑ o inclinando el joystick hacia arriba.'],
 swim:['Túnel sumergido','Nada con el joystick o las flechas. Busca las burbujas de oxígeno.'],
 gears:['Engranajes gigantes','Espera la plataforma y salta de un engranaje a otro.'],
 cart:['Vagonetas mineras','La vagoneta avanza sola. Salta los cortes y agáchate bajo las vigas.']
};

export const OXYGEN=24;
export const GYM_GROUND=337;
const BASE=GYM_GROUND;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const wrap=(v,period)=>((v%period)+period)%period;

export function addSegment(kind,x,put,addHazard,mark){
 const deck=(x,w,y=BASE,material='steel',options={})=>Object.assign(put(x,w,y,material),options);
 const entry=deck(x,280),begin=x+168;
 mark(entry,x+102);
 const s={kind,begin,end:begin,entry:entry.id};
 let next=x+280;
 if(kind==='chase'){
  for(let i=0;i<27;i++){
   const floor=deck(next+(i?82:0),356+(i%4)*19,BASE+(i%3-1)*15,'rock');
   if(i%4===1)addHazard(floor,'gantry',.57,i);
   if(i%4===3)addHazard(floor,'barrel',.52,i);
   next=floor.x+floor.w;
  }
 }
 if(kind==='ropes'){
  s.ropes=Array.from({length:5},(_,i)=>({x:next+92+i*168,y:123,length:162,index:i}));
  next=s.ropes.at(-1).x+108;
 }
 if(kind==='bridge'){
  for(let i=0;i<12;i++){
   deck(next+i*57,54,BASE+Math.sin(i/11*Math.PI)*22,'wood',{bridge:i,collapse:i%3===1});
  }
  next+=12*57;
 }
 if(kind==='escape'){
  s.ladders=[];s.ladderDecks=[];
  for(let i=0;i<4;i++){
   const left=next-88;
   const bottom=i===0?BASE:BASE-63*i;
   const top=bottom-63;
   s.ladders.push({x:left+51,bottom,top});
   s.ladderDecks.push(deck(left-12,213,top,'concrete',{escapeDeck:true}).id);
   if(i===1)deck(left+11,87,top-49,'steel',{bridge:3,collapse:true});
   if(i===2)deck(left+214,106,top+5,'steel',{motion:{type:'slide',radius:60,speed:1.1,phase:.6}});
   next=left+(i===2?396:236);
  }
  s.upper=deck(next-88,258,BASE-252,'concrete');
  deck(next+202,202,BASE-164,'concrete');
  deck(next+437,202,BASE-82,'concrete');
  next+=662;
 }
 if(kind==='swim'){
  const cells=51,length=650;
  s.cells=cells;s.cellSize=length;
  s.waterStart=next;
  s.waterEnd=next+cells*length;
  for(let i=8;i<cells;i+=8)mark(null,next+i*length+35,260);
  next=s.waterEnd;
 }
 if(kind==='gears'){
  s.gears=Array.from({length:3},(_,i)=>({x:next+148+i*221,y:[340,310,340][i],radius:[79,88,79][i],speed:[1,-.83,1.16][i]}));
  for(const [i,gear] of s.gears.entries())for(let n=0;n<3;n++){
   deck(gear.x-48,96,gear.y,'steel',{motion:{type:'gear',radius:gear.radius,speed:gear.speed,phase:n*Math.PI*2/3+i*.53}});
  }
  next=s.gears.at(-1).x+105;
 }
 if(kind==='cart'){
  s.railStart=next;
  s.rails=Array.from({length:17},(_,i)=>{
   const rail=deck(next,385+(i%3)*36,BASE+(i%4-1)*17,i%2?'steel':'wood',{
    rail:true,profile:i%4===1?'rail-grade':null
   });
   if(i%3!==1)addHazard(rail,'gantry',.6,i);
   next=rail.x+rail.w+95+(i%3)*13;
   return rail;
  });
 }
 const exit=deck(next,340,BASE,kind==='chase'?'rock':'steel');
 s.exit=exit.id;s.end=next+36;
 mark(exit,next+85);
 return {segment:s,next:exit.x+exit.w+90};
}

export function segmentAt(level,x){
 return level.segments.find(s=>x>=s.begin&&x<s.end);
}

export function ropeEnd(rope,time,lean=0){
 const angle=Math.sin(time*1.55-rope.index*.65)*.51+lean;
 return {x:rope.x+Math.sin(angle)*rope.length,y:rope.y+Math.cos(angle)*rope.length,angle};
}

export function boulderAt(s,time,entered){
 const t=Math.max(0,time-entered);
 return Math.min(s.end-78,s.begin-225+147*t+.92*t*t);
}

export function floodAt(time,entered){
 return 493-Math.max(0,time-entered)*12.3;
}

export function bridgeGone(platform,time){
 return platform.collapse&&wrap(time+platform.bridge*.38,5.8)>4.67;
}

const lane=[140,275,382,265,152,305,380,222,120,257,365,274];
export function swimCell(s,i,time){
 const x=s.waterStart+i*s.cellSize;
 const y=lane[i%lane.length];
 const moving=i%4===2;
 const opening=y+(moving?Math.sin(time*1.06+i)*25:0);
 const alternate=i%5===3?(y>264?143:381):null;
 return {x,y,opening,alternate,divider:i%3===1,
  turbine:i%3!==2,speed:i%2?-1.9:2.25,bubble:x+480};
}

export function swimInput(p,s,time){
 const index=clamp(Math.floor((p.x-s.waterStart)/s.cellSize),0,s.cells-1);
 const cell=swimCell(s,index,time);
 const distance=p.x-cell.x;
 const desired=distance<268?cell.opening:distance<540?cell.y:index===s.cells-1?273:swimCell(s,index+1,time).opening;
 return {dir:1,vertical:Math.abs(desired-p.y)>8?Math.sign(desired-p.y):0};
}
