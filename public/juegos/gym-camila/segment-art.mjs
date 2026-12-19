import {boulderAt,floodAt,GYM_GROUND as BASE,ropeEnd,swimCell} from './segments.mjs';

const TAU=Math.PI*2;
const random=n=>{const x=Math.sin(n*35.771+4)*21761.341;return x-Math.floor(x);};
function stroke(ctx,points,width,color){
 ctx.beginPath();
 for(const [i,[x,y]] of points.entries())i?ctx.lineTo(x,y):ctx.moveTo(x,y);
 ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
function rect(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
function disk(ctx,x,y,r,color){
 ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=color;ctx.fill();
}
function shape(ctx,points,color){
 ctx.beginPath();
 for(const [i,[x,y]] of points.entries())i?ctx.lineTo(x,y):ctx.moveTo(x,y);
 ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function sprite(width,height,paint){
 const image=document.createElement('canvas');
 image.width=width;image.height=height;
 paint(image.getContext('2d'));
 return image;
}

export function makeGymSegmentArt(ctx,atlas){
 const cache=new Map();
 function texture(g,x,y,w,h,rock=false){
  if(atlas.naturalWidth)g.drawImage(atlas,atlas.width*.52,atlas.height*(rock?.025:.52),atlas.width*.43,atlas.height*.42,x,y,w,h);
 }
 function steel(g,x,y,w,h){
  if(atlas.naturalWidth)g.drawImage(atlas,atlas.width*.04,atlas.height*.54,atlas.width*.42,atlas.height*.4,x,y,w,h);
 }
 function item(name){
  if(cache.has(name))return cache.get(name);
  let image;
  if(name==='rock')image=sprite(160,160,g=>{
   const outline=Array.from({length:23},(_,i)=>{
    const a=i/23*TAU,r=74+random(i)*4;
    return [80+Math.cos(a)*r,80+Math.sin(a)*r];
   });
   shape(g,outline,'#754d38');
   g.save();g.clip();texture(g,0,0,160,160,true);
   const shade=g.createRadialGradient(44,39,8,109,126,130);
   shade.addColorStop(0,'#f9ae706e');shade.addColorStop(.53,'#5c362455');shade.addColorStop(1,'#1d1318df');
   rect(g,0,0,160,160,shade);
   for(let i=0;i<13;i++){
    const x=random(i+30)*158,y=random(i+50)*147;
    stroke(g,[[x,y],[x+15,y-12],[x+29,y-7],[x+44,y-20]],2.6,'#291c1ac9');
    stroke(g,[[x+2,y+2],[x+15,y-10],[x+29,y-5],[x+44,y-18]],.8,'#eabb8765');
   }
   g.restore();g.lineWidth=3;g.strokeStyle='#302019';g.beginPath();
   for(const [i,[x,y]] of outline.entries())i?g.lineTo(x,y):g.moveTo(x,y);
   g.closePath();g.stroke();
  });
  if(name==='gear'||name==='turbine')image=sprite(228,228,g=>{
   const turbine=name==='turbine',cx=114,cy=114;
   const outer=Array.from({length:72},(_,i)=>{
    const a=i/72*TAU,r=i%4===1||i%4===2?111:101;
    return [cx+Math.cos(a)*r,cy+Math.sin(a)*r];
   });
   shape(g,outer,turbine?'#274b52':'#623e2d');
   g.save();g.clip();steel(g,0,0,228,228);
   rect(g,0,0,228,228,turbine?'#1a4d58a8':'#7b4a2f7c');
   const rim=g.createRadialGradient(cx,cy,74,cx,cy,114);
   rim.addColorStop(0,'#09090b');rim.addColorStop(.24,'#221a1ae0');rim.addColorStop(.61,'#e7a36c25');rim.addColorStop(1,'#261815ba');
   rect(g,0,0,228,228,rim);g.restore();
   g.beginPath();g.arc(cx,cy,95,0,TAU);g.lineWidth=3;g.strokeStyle=turbine?'#53777b':'#653e28';g.stroke();
   disk(g,cx,cy,81,turbine?'#0b2530d9':'#1d171ac4');
   g.save();g.translate(cx,cy);
   for(let i=0;i<6;i++){
    g.rotate(TAU/6);
    shape(g,[[13,-17],[74,-24],[88,-13],[88,8],[24,18]],turbine?'#325564':'#815434');
    g.save();g.clip();steel(g,12,-25,82,46);rect(g,12,-25,82,46,turbine?'#0c3a569e':'#512f2581');
    const relief=g.createLinearGradient(16,-23,19,20);
    relief.addColorStop(0,'#ffd4a075');relief.addColorStop(.22,'#4d2d2025');relief.addColorStop(1,'#120c16c2');
    rect(g,12,-25,82,46,relief);g.restore();
    stroke(g,[[21,-14],[74,-21],[84,-13]],1.3,turbine?'#8ab6bf':'#e6af7c');
    for(const x of [68,80]){
     disk(g,x,0,3.2,'#251d1c');disk(g,x-.6,-.9,1.6,'#b99673');
    }
   }
   g.restore();
   disk(g,cx,cy,30,turbine?'#17333f':'#402c26');
   disk(g,cx-2,cy-2,25,turbine?'#51757b':'#b78760');
   disk(g,cx,cy,15,turbine?'#233e44':'#50392f');
   for(let i=0;i<8;i++)disk(g,cx+Math.sin(i*TAU/8)*21,cy+Math.cos(i*TAU/8)*21,2,'#1c1816');
  });
  if(name==='cart')image=sprite(104,49,g=>{
   for(const x of [24,81]){
    disk(g,x,37,11,'#1a171a');disk(g,x,37,7,'#8a7565');disk(g,x,37,3,'#352922');
   }
   shape(g,[[3,7],[101,7],[89,34],[16,34]],'#43302b');
   g.save();g.clip();texture(g,2,7,99,27);
   rect(g,0,8,105,27,'#4b272865');
   for(let i=0;i<6;i++)shape(g,[[i*18,17],[i*18+6,17],[i*18-1,25],[i*18-7,25]],'#cd9148');
   g.restore();
   rect(g,2,5,100,5,'#b58554');rect(g,2,4,100,1,'#f8c67c');
   stroke(g,[[16,33],[89,33]],3,'#21171a');
  });
  if(name==='tunnel-wall')image=sprite(74,186,g=>{
   const edge=[[7,0],[66,0],[71,20],[67,54],[70,89],[65,132],[68,186],[7,186],[5,155],[11,118],[6,92],[8,44]];
   shape(g,edge,'#304749');
   g.save();g.clip();texture(g,0,0,74,186);
   const tint=g.createLinearGradient(3,0,70,0);
   tint.addColorStop(0,'#071d25e3');tint.addColorStop(.18,'#16637688');tint.addColorStop(.66,'#173f4c98');tint.addColorStop(1,'#081c28ee');
   rect(g,0,0,74,186,tint);g.restore();
   for(let y=8;y<186;y+=32){
    stroke(g,[[8,y],[66,y+3]],1.4,'#101c22a4');
    stroke(g,[[13,y+2],[63,y+4]],1,'#90b2a24a');
   }
   stroke(g,[[7,0],[10,53],[8,87],[12,140],[8,185]],2.4,'#9cc3ba55');
  });
  if(name==='seabed')image=sprite(330,143,g=>{
   const ridge=[[0,58],[35,54],[57,65],[77,36],[109,44],[133,25],[151,44],[175,48],[195,36],[219,66],[252,56],[280,37],[301,49],[329,58],[330,143],[0,143]];
   shape(g,ridge,'#18343d');
   g.save();g.clip();texture(g,0,26,330,116,true);
   const shade=g.createLinearGradient(0,19,0,142);
   shade.addColorStop(0,'#1d6c7885');shade.addColorStop(.55,'#0b4155b7');shade.addColorStop(1,'#080f1beb');
   rect(g,0,21,330,122,shade);g.restore();
   for(let i=0;i<7;i++){
    const x=26+i*42,y=60+random(i)*24;
    for(let n=0;n<4;n++)stroke(g,[[x,y],[x+n*4-9,y-11],[x+n*5-11,y-22-random(i+n)*14]],1.65,'#40766b9c');
   }
  });
  cache.set(name,image);
  return image;
 }
 function rotated(name,x,y,size,angle){
  const im=item(name);
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.drawImage(im,-size/2,-size/2,size,size);ctx.restore();
 }
 function water(top,left,width,height,time,deep){
  const key='water:'+Math.round(height/16)+':'+deep;
  if(!cache.has(key))cache.set(key,sprite(4,Math.max(64,Math.ceil(height)),g=>{
   const shade=g.createLinearGradient(0,0,0,g.canvas.height);
   shade.addColorStop(0,deep?'#17647c81':'#267e92c5');
   shade.addColorStop(.37,deep?'#0c576bb9':'#21566de3');
   shade.addColorStop(1,deep?'#071e2cf7':'#142d43fb');rect(g,0,0,4,g.canvas.height,shade);
  }));
  ctx.drawImage(cache.get(key),left,top,width,height);
  const phase=time*2;
  for(let x=Math.floor(left/33)*33;x<left+width+33;x+=33){
   const y=top+Math.sin(x*.047+phase)*3;
   stroke(ctx,[[x,y],[x+14,y+1],[x+32,y-1]],1.8,'#b9eee68d');
  }
 }
 function ladder(l){
  for(const x of [l.x-12,l.x+12]){
   stroke(ctx,[[x,l.bottom+11],[x,l.top-15]],5,'#302722');
   stroke(ctx,[[x-1,l.bottom+10],[x-1,l.top-14]],2,'#c09563');
  }
  for(let y=l.top-7;y<=l.bottom;y+=12){
   stroke(ctx,[[l.x-11,y],[l.x+11,y]],3,'#9b784e');
   stroke(ctx,[[l.x-10,y-1],[l.x+10,y-1]],1,'#dcb57f');
  }
 }
 function swimDetails(s,left,width,time,floor){
  const first=Math.max(0,Math.floor((left-s.waterStart)/s.cellSize));
  const last=Math.min(s.cells-1,Math.floor((left+width-s.waterStart)/s.cellSize));
  for(let i=first;i<=last;i++){
   const c=swimCell(s,i,time),x=c.x+172;
   const openings=[[c.opening-46,c.opening+46]];
   if(c.alternate!==null)openings.push([c.alternate-43,c.alternate+43]);
   openings.sort((a,b)=>a[0]-b[0]);
   const facing=i%2?-1:1;
   let previous=73;
   function shaft(top,bottom,at=x){
    if(bottom<=top)return;
    const wall=item('tunnel-wall');
    for(let y=top;y<bottom;y+=186){
     const slice=Math.min(186,bottom-y);
     ctx.drawImage(wall,0,0,wall.width,slice,at-34,y,68,slice);
    }
   }
   for(const [high,low] of openings){
    shaft(previous,high);
    for(const y of [high-12,low]){
     rect(ctx,x-36,y,72,11,'#213a3f');
     stroke(ctx,[[x-35,y+2],[x+35,y+2]],2,'#869790');
     for(let n=-27;n<28;n+=13)shape(ctx,[[x+n,y+3],[x+n+4,y+3],[x+n+1,y+8],[x+n-3,y+8]],'#987b43');
     rect(ctx,x+facing*27-2,y+2,4,7,'#9ff9df');
    }
    previous=low;
   }
   shaft(previous,floor);
   if(c.divider){
    const edge=c.y>260?c.y-91:c.y+91;
    const top=c.y>260?73:edge,bottom=c.y>260?edge:floor;
    shaft(top,bottom,c.x+287);
    stroke(ctx,[[c.x+259,edge],[c.x+315,edge]],3,'#547e78');
   }
   if(c.turbine)rotated('turbine',c.x+350,c.y>260?145:368,102,time*c.speed);
   rect(ctx,c.bubble-27,c.y+34,54,10,'#212e35');
   stroke(ctx,[[c.bubble-28,c.y+34],[c.bubble+28,c.y+34]],2,'#849082');
   disk(ctx,c.bubble,c.y+31,9,'#315761');disk(ctx,c.bubble,c.y+29,5,'#91e3d5');
   for(let b=0;b<8;b++){
    const age=(time*.67+b*.137)%1;
    const by=c.y+30-age*99,bx=c.bubble+Math.sin(b*1.2+time*2.3)*11*age;
    ctx.beginPath();ctx.arc(bx,by,2+random(b)*4,0,TAU);ctx.lineWidth=1.1;ctx.strokeStyle='#9bf6e7a8';ctx.stroke();
   }
  }
 }
 function draw(s,r,players,left,width,time,top,height,prop){
  if(!s)return;
  const within=x=>x>=left-180&&x<=left+width+180;
  if(s.kind==='chase'){
   const finished=r?.x>=s.end;
   const x=finished?s.end-78:boulderAt(s,time,r?.section===s.kind?r.entered:time);
   for(let n=0;n<(finished?0:11);n++){
    const age=(time*1.8+n*.13)%1;
    ctx.globalAlpha=(1-age)*.38;
    disk(ctx,x-55-age*103,BASE-8-age*(11+random(n)*30),4+age*14,'#d59a72');
   }
   ctx.globalAlpha=1;
   rotated('rock',x,BASE-66,152,finished?1.7:time*2.75);
  }
  if(s.kind==='ropes'){
   const from=s.ropes[0].x-100,to=s.ropes.at(-1).x+100;
   prop('truss',from,86,to-from,31);
   for(const rope of s.ropes){
    if(!within(rope.x))continue;
    const rider=players.find(p=>p.runner.section==='ropes'&&p.runner.grip===rope.index&&p.runner.x>=s.begin&&p.runner.x<s.end);
    const hand=rider?{x:rider.runner.x,y:rider.runner.y-32}:ropeEnd(rope,time);
    stroke(ctx,[[rope.x,rope.y],[hand.x,hand.y+13]],6,'#271b1a');
    stroke(ctx,[[rope.x-1,rope.y],[hand.x-1,hand.y+13]],3,'#c89d60');
    for(let i=1;i<27;i++){
     const step=i/27,x=rope.x+(hand.x-rope.x)*step,y=rope.y+(hand.y+13-rope.y)*step;
     stroke(ctx,[[x-2,y+1.2],[x+2,y-1.2]],1,'#795132');
    }
    disk(ctx,rope.x,rope.y-2,10,'#241b19');disk(ctx,rope.x,rope.y-2,8,'#79543b');disk(ctx,rope.x,rope.y-2,3.5,'#c2975c');
   }
  }
  if(s.kind==='gears')for(const gear of s.gears){
   if(!within(gear.x))continue;
   rotated('gear',gear.x,gear.y,gear.radius*2+58,time*gear.speed);
  }
  if(s.kind==='escape'){
   const rising=floodAt(time,r?.section===s.kind?r.entered:time);
   const y=r?.escaped?Math.max(377,rising):rising;
   if(y<top+height)water(y,left,width,top+height-y,time,false);
  }
  if(s.kind==='swim'&&r?.sinking){
   const surface=57;
   water(surface,left,width,Math.max(1,top+height-surface),time,true);
   const seabed=item('seabed');
   for(let x=Math.floor(left/325)*325;x<left+width+325;x+=325)ctx.drawImage(seabed,x,top+height-126,330,143);
   for(let x=Math.floor(left/175)*175;x<left+width+175;x+=175){
    const seed=Math.floor(x/175),shine=Math.sin(time*.27+seed)*12;
    shape(ctx,[[x+shine,surface],[x+28+shine,surface],[x-80,392],[x-118,417]],'#7de9d20a');
    for(let n=0;n<5;n++)disk(ctx,x+random(seed+n)*175,104+((time*(3+n)+random(seed+n*7)*370)%325),.6+random(n),'#b4e1d340');
   }
   swimDetails(s,left,width,time,top+height);
  }
 }
 function foreground(s,left,width){
  if(s.kind==='escape')for(const l of s.ladders){
   if(l.x>=left-20&&l.x<=left+width+20)ladder(l);
  }
  if(s.kind==='bridge'){
   const visible=s.planks.filter(p=>p.x+p.w>=left-160&&p.x<=left+width+160);
   const span=visible.map(p=>[p.x+p.w/2,p.y-28-(p.bridge%2)*4]);
   if(span.length>1){
    stroke(ctx,span,4,'#4b2c20');stroke(ctx,span,1.7,'#ba8d55');
   }
   for(const p of visible){
    if(p.bridge%2&&p.kind!=='steel')continue;
    const x=p.x+p.w/2,y=p.y;
    stroke(ctx,[[x,y-40],[x,y+2]],4,'#563522');
    stroke(ctx,[[x-1,y-40],[x-1,y]],1,'#b28751');
   }
  }
 }
 function cart(x,y,duck){
  ctx.drawImage(item('cart'),x-38,y-26,76,36);
  if(duck)stroke(ctx,[[x-35,y-22],[x+36,y-22]],1,'#e8b47e');
 }
 atlas.addEventListener('load',()=>cache.clear(),{once:true});
 return {draw,foreground,cart};
}
