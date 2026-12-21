import {atHeight,beltBounds,hazardPosition,platformX,STAGES,surfaceHeight,TERRAIN_PROFILES} from './course.mjs';
import {worldAtlasUrl} from '../world-avatar-url.mjs';
import {castHeightRatio,spriteMirror} from '../world-cast-proportions.mjs';
import {GYM_ATLAS,runnerMotion} from './motion.mjs';
import {bridgeGone,segmentAt} from './segments.mjs';
import {makeGymSegmentArt} from './segment-art.mjs';

const colors={
 rock:['#b86d43','#644030','#362729','#de935b'],
 steel:['#b57a4c','#65504a','#2c252b','#e2a05e'],
 wood:['#be8556','#805238','#3d2926','#e6a169'],
 concrete:['#a39a80','#626260','#303a42','#dec29a'],
 container:['#aa7450','#705149','#3f3135','#dfa066']
};
const frac=n=>n-Math.floor(n);
const random=n=>frac(Math.sin(n*73.197)*41527.1413);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const RIVAL_ALPHA=.64;
const htmlImage=src=>{const im=new Image();im.decoding='async';im.src=src;return im;};
const spritePath=id=>new URL('..'+worldAtlasUrl(id,true).replace('/juegos',''),import.meta.url).href;

function poly(ctx,fill,points,stroke){
 ctx.beginPath();
 points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 ctx.closePath();
 ctx.fillStyle=fill;ctx.fill();
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}
}
function box(ctx,x,y,w,h,fill){
 ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);
}
function line(ctx,s,w,...points){
 ctx.strokeStyle=s;ctx.lineWidth=w;ctx.beginPath();
 points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
}
function paintSurface(ctx,atlas,kind,x,y,w,h,variant){
 if(!atlas.naturalWidth)return;
 const tile=atlas.naturalWidth/2;
 const tileX=['rock','concrete'].includes(kind)?tile:0,tileY=['steel','concrete','wood'].includes(kind)?tile:0;
 const container=kind==='container',stripe=kind==='steel'||kind==='wood';
 const sourceY=container?tileY+((variant%3)*.335+.025)*tile:tileY+tile*.03;
 const sourceH=container?tile*.278:stripe?tile*.11:tile*.92;
 ctx.drawImage(atlas,tileX+3,sourceY,tile-6,sourceH,x,y,w,h);
}
function shapedMaterial(ctx,p,atlas){
 const {id,x,w,y,kind,profile}=p,[light,mid,shadow,edge]=colors[kind];
 const top=TERRAIN_PROFILES[profile].map(([u,v])=>[x+u*w,y+v]);
 const base=y+(profile==='arch'?53:profile==='cradle'?64:38);
 const toes=profile==='arch'?[[x+w*.83,base],[x+w*.61,base+10],[x+w*.29,base+8],[x+w*.1,base-4]]:
  profile==='cradle'?[[x+w*.9,base-11],[x+w*.72,base+9],[x+w*.25,base+10],[x+w*.065,base-9]]:
   [[x+w-6,base-7],[x+w*.77,base-7],[x+w*.43,base+2],[x+14,base]];
 for(const u of [.19,.57,.86]){
  const a=x+w*u,b=Math.min(x+w-17,a+w*.25),bottom=kind==='concrete'?455:479;
  poly(ctx,'#2f272c',[[a-9,base-9],[a+10,base-9],[a+15,bottom],[a-10,bottom]],'#211c24');
  line(ctx,'#9473596e',2,[a-6,base-6],[a-7,bottom-4]);
  if(b>a+14){
   line(ctx,'#201e27',5,[a,base-11],[b,bottom-16],[b,base+3],[a,bottom-29]);
   line(ctx,'#8b6c566e',1.2,[a+1,base-8],[b,bottom-18]);
  }
 }
 poly(ctx,mid,[...top,...toes],'#291e23');
 ctx.save();ctx.clip();
 paintSurface(ctx,atlas,kind,x-1,y-44,w+3,base-y+58,id);
 const fade=ctx.createLinearGradient(0,y-20,0,base+3);
 fade.addColorStop(0,'#17111900');fade.addColorStop(1,'#1f1520ac');box(ctx,x,y-44,w,base-y+61,fade);
 ctx.restore();
 line(ctx,'#1b141c',10,...top.map(([a,b])=>[a,b+3]));
 line(ctx,light,6,...top.map(([a,b])=>[a,b+2]));
 line(ctx,edge,1.9,...top);
 if(profile==='arch'||profile==='cradle'){
  for(const u of [.13,.34,.54,.74,.89]){
   const a=x+w*u;
   ctx.beginPath();ctx.ellipse(a,base-9,5,5,0,0,Math.PI*2);ctx.fillStyle=shadow;ctx.fill();
   box(ctx,a-2,base-11,3,2,edge);
  }
 }else{
  for(const [a,b] of top.slice(1,-1)){
   box(ctx,a-2,b+7,4,4,shadow);box(ctx,a-1,b+8,2,2,edge);
  }
 }
}
function material(ctx,platform,time,atlas){
 const {id,x,w,kind}=platform,y=atHeight(platform,time),[light,mid,shade,edge]=colors[kind];
 if(kind==='rock'){
  poly(ctx,mid,[[x,y+3],[x+w,y+1],[x+w-10,y+50],[x+w+8,y+94],[x+w-15,554],[x,554]],'#241a1c');
  ctx.save();ctx.clip();
  paintSurface(ctx,atlas,kind,x,y,w,220,id);
  const shadeFade=ctx.createLinearGradient(0,y,0,548);
  shadeFade.addColorStop(0,'#4d2e2024');shadeFade.addColorStop(1,'#1b1320d9');
  box(ctx,x-5,y,w+14,550-y,shadeFade);
  ctx.restore();
  for(let n=0;n<Math.ceil(w/64);n++){
   const a=x+n*64,b=Math.min(a+62,x+w);
   poly(ctx,n%2?'#2e1c223d':'#51363822',[[a,y+12],[b,y+10],[b-9,y+53],[b+5,y+92],[b-28,541],[a+3,541],[a-13,y+98],[a+14,y+59]],'#38282947');
   line(ctx,'#c0875645',2,[a+10,y+16],[a+20,y+51],[a+3,y+82]);
  }
 }else{
  const depth=kind==='container'?72:kind==='concrete'?38:16;
  for(let col=24;col<w-8;col+=128){
   const a=x+col,b=Math.min(a+107,x+w-8),base=kind==='concrete'?449:475;
   if(kind==='concrete'){
    poly(ctx,'#46515a',[[a,y+depth-4],[a+27,y+depth-4],[a+21,base],[a-5,base]],'#354047');
    ctx.save();ctx.clip();ctx.globalAlpha=.62;paintSurface(ctx,atlas,kind,a-6,y+depth-4,36,base-y-depth+4,id);ctx.restore();
    line(ctx,'#8d8b76',2,[a+3,y+depth],[a-3,base]);
   }else{
    line(ctx,'#211b22',8,[a,y+depth],[a+2,base]);
    line(ctx,'#1d1820',5,[a,y+depth+8],[b,base-22],[b,y+depth+8],[a+2,base-22]);
    line(ctx,'#644938',2,[a+2,y+depth],[a+4,base]);
    line(ctx,'#9e6e4a6b',1.3,[a+2,y+depth+10],[b-1,base-24],[b-1,y+depth+10],[a+4,base-25]);
    if(col%256===24)line(ctx,'#19171ba1',2,[a+3,y+depth+4],[a+40,y+depth+42],[a+64,y+depth+48],[b,y+depth+22]);
    line(ctx,'#b5865c50',1.35,[a-2,y+depth],[a,base]);
   }
  }
  poly(ctx,mid,[[x,y+3],[x+w,y+3],[x+w-3,y+depth],[x+2,y+depth]],'#241a1c');
  ctx.save();ctx.clip();paintSurface(ctx,atlas,kind,x,y+4,w,depth,id);ctx.restore();
  box(ctx,x+3,y+depth-4,w-7,3,shade);
  if(kind==='container'){
   if(!atlas.naturalWidth)for(let a=10;a<w-9;a+=16){box(ctx,x+a,y+11,3,depth-18,shade);box(ctx,x+a+3,y+11,2,depth-18,'#bea08240');}
   box(ctx,x+2,y+depth-12,w-6,8,'#34202477');
   const center=x+w*.52;
   line(ctx,'#cb715eaa',7,[center-15,y+23],[center+14,y+54]);line(ctx,'#cb715eaa',7,[center+15,y+22],[center-14,y+54]);
  }
  if(kind==='wood')for(let a=13;a<w-8;a+=32)line(ctx,'#2b1e19',1,[x+a,y+5],[x+a-1,y+depth-2]);
  if(kind==='steel'){
   ctx.save();ctx.beginPath();ctx.rect(x+3,y+4,w-6,10);ctx.clip();
   for(let a=-4;a<w;a+=32)poly(ctx,'#c78a45',[[x+a,y+4],[x+a+13,y+4],[x+a+7,y+14],[x+a-6,y+14]]);
   ctx.restore();
  }
 }
 poly(ctx,light,[[x-4,y],[x+3,y-2],[x+w-5,y-2],[x+w+4,y+1],[x+w+1,y+6],[x,y+6]],'#291d1d');
 line(ctx,edge,1.8,[x+5,y-.8],[x+w-7,y-.8]);
 for(let j=0;j<Math.floor(w/13);j++){
  const xx=x+5+random(id*103+j)*(w-10),yy=y+2+random(j+id*107)*10;
  line(ctx,j%2?'#efd8a747':'#38262480',.8,[xx,yy],[xx+3+random(j)*6,yy-.7]);
 }
}
function machine(ctx,h,position,atlas){
 const {x,y,bottom,active,warning,clearance}=position,w=h.w,left=x-w/2,right=x+w/2,floor=bottom+clearance;
 const isGantry=h.kind==='gantry',press=h.kind==='press';
 const side=isGantry?15:12,body=isGantry?25:press?22:16;
 for(const edge of [left-side,right]){
  box(ctx,edge,y+11,side,floor-y-11,'#281e24');
  paintSurface(ctx,atlas,'steel',edge+2,y+15,side-4,floor-y-20,h.id);
  box(ctx,edge+1,y+14,2,floor-y-20,'#ba8a5d8c');
  box(ctx,edge-3,floor-6,side+7,6,'#34292b');
  line(ctx,'#19141b',1,[edge-3,floor],[edge+side+4,floor]);
  for(let t=y+22;t<floor-9;t+=23)box(ctx,edge+side-5,t,3,3,'#d09b60');
 }
 if(isGantry){
  const mid=y+45;
  line(ctx,'#31242b',9,[left,mid],[left+24,mid+25],[left,mid+50],[left+24,mid+70]);
  line(ctx,'#31242b',9,[right,mid],[right-24,mid+25],[right,mid+50],[right-24,mid+70]);
  box(ctx,left,y+37,w,7,'#583c2d');
  box(ctx,left,bottom-body,w,body,'#704e3c');
  paintSurface(ctx,atlas,'steel',left,bottom-body,w,body,h.id);
 }else if(press){
  const liftTop=y+25;
  for(const rod of [-21,21]){
   box(ctx,x+rod-5,liftTop,10,Math.max(4,bottom-body-liftTop),'#221d23');
   box(ctx,x+rod-2,liftTop,4,Math.max(4,bottom-body-liftTop),'#a8a6a0');
  }
  poly(ctx,'#4f3739',[[left-6,bottom-body],[right+6,bottom-body],[right+3,bottom],[left-3,bottom]],'#211923');
  paintSurface(ctx,atlas,'steel',left,bottom-body+2,w,body-4,h.id);
 }else{
  const panelTop=y+23;
  if(bottom>panelTop){
   box(ctx,left,panelTop,w,bottom-panelTop,'#62666a');
   paintSurface(ctx,atlas,'concrete',left+2,panelTop,w-4,bottom-panelTop,h.id);
   for(let i=9;i<w-7;i+=10)line(ctx,'#24252eaa',2,[left+i,panelTop],[left+i,bottom-3]);
  }
 }
 ctx.save();ctx.beginPath();ctx.rect(left,bottom-7,w,5);ctx.clip();
 box(ctx,left,bottom-7,w,5,'#34242a');
 for(let dx=-4;dx<w;dx+=14)poly(ctx,'#d8a35c',[[left+dx,bottom-7],[left+dx+7,bottom-7],[left+dx+3,bottom-2],[left+dx-4,bottom-2]]);
 ctx.restore();
 const plate=y+8,light=isGantry?'#f5b95d':warning?'#ffba4f':active?'#f36d62':'#89e2a9';
 poly(ctx,'#31262c',[[left-7,plate-4],[right+7,plate-4],[right+5,plate+20],[left-5,plate+20]],'#19131b');
 line(ctx,'#937454',1.4,[left-4,plate-3],[right+4,plate-3]);
 const glow=ctx.createRadialGradient(x,plate+6,0,x,plate+6,14);glow.addColorStop(0,light+'94');glow.addColorStop(1,light+'00');
 box(ctx,x-14,plate-8,28,28,glow);
 box(ctx,x-3,plate+3,6,5,light);
 ctx.fillStyle='#fbebcc';ctx.font='700 9px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText(isGantry?'AGÁCHATE':warning?'CIERRA':active?'ESPERA':'PASA',x,plate+14,w-4);
}
function beltArt(ctx,p,y,time){
 const [start,end]=beltBounds(p),w=end-start;
 box(ctx,start-4,y-2,w+8,13,'#292328');
 box(ctx,start,y,w,4,'#656769');
 line(ctx,'#b3a17d',1,[start,y-1],[end,y-1]);
 ctx.save();ctx.beginPath();ctx.rect(start,y,w,12);ctx.clip();
 const motion=frac(time*3.8*p.belt)*22;
 for(let x=start+motion-22;x<end+16;x+=22){
  box(ctx,x,y+6,13,3,'#554450');
  line(ctx,'#dc9f56',1.6,[x+5-p.belt*3,y+2],[x+5+p.belt*3,y+6],[x+5-p.belt*3,y+10]);
 }
 ctx.restore();
 for(const x of [start-4,end-4]){
  box(ctx,x,y-3,8,15,'#654836');
  box(ctx,x+2,y+1,3,3,'#e3b371');
 }
}
function obstacle(ctx,h,time,atlas){
 const pos=hazardPosition(h,time),{x,y,active}=pos,w=h.w,high=h.h,l=x-w/2;
 if(['gantry','gate','press'].includes(h.kind)){machine(ctx,h,pos,atlas);return;}
 if(h.kind==='drum'){
  ctx.save();ctx.translate(x,y+high/2);ctx.rotate(pos.angle);
  ctx.beginPath();ctx.arc(0,0,w/2,0,Math.PI*2);ctx.clip();
  box(ctx,-w/2,-high/2,w,high,'#b36641');
  paintSurface(ctx,atlas,'container',-w/2,-high/2,w,high,h.id);
  ctx.strokeStyle='#242029';ctx.lineWidth=3;ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,w*.31,0,Math.PI*2);ctx.strokeStyle='#d8a76c';ctx.lineWidth=1.5;ctx.stroke();
  for(let i=0;i<4;i++){const a=i*Math.PI/2;box(ctx,Math.cos(a)*8-2,Math.sin(a)*8-2,4,4,'#dda072');}
  ctx.restore();
  return;
 }
 if(h.kind==='steam'){
  box(ctx,l-2,y+high-7,w+4,7,'#2b2424');box(ctx,l+2,y+high-7,w-4,2,'#deae70');
  const q=(time+h.phase)%3.8;
  const glow=ctx.createRadialGradient(x,y+high-3,3,x,y+high-3,26);
  glow.addColorStop(0,active?'#c3ffff7e':'#ef9d4c82');glow.addColorStop(1,'#0000');box(ctx,x-26,y+high-29,52,52,glow);
  if(q>1.95)for(let i=0;i<7;i++){
   const t=frac(time*2.4+i*.31),spread=(i-3)*4+t*(i-3)*8;
   ctx.fillStyle=active?`rgba(212,244,246,${.55*(1-t)})`:`rgba(255,224,178,${.34*(1-t)})`;
   ctx.beginPath();ctx.arc(x+spread,y+high-6-t*(active?61:15),4+t*9,0,Math.PI*2);ctx.fill();
  }
 }else if(h.kind==='spikes'){
  for(let a=0;a<5;a++){
   const sx=l+a*(w/5);
   poly(ctx,a%2?'#938e89':'#d1b8a1',[[sx,y+high],[sx+5,y+(a%2?4:0)],[sx+12,y+high]],'#2b2326');
   line(ctx,'#f9d3a1',1,[sx+5,y+4],[sx+3,y+high-1]);
  }
 }else if(h.kind==='crate'){
  poly(ctx,'#7b5136',[[l,y+2],[l+w,y],[l+w-1,y+high],[l+2,y+high]],'#2f1f1c');
  box(ctx,l+5,y+7,w-10,high-14,'#503929');
  line(ctx,'#b88150',5,[l+7,y+9],[l+w-7,y+high-7]);line(ctx,'#a7754e',5,[l+w-7,y+8],[l+7,y+high-7]);
  line(ctx,'#e0a46a',2,[l+3,y+3],[l+w-3,y+3]);
 }else{
  if(h.kind==='log'){
   line(ctx,'#1c1b23',3,[h.x-9,y-148],[l+6,y+7]);
   line(ctx,'#1c1b23',3,[h.x+9,y-148],[l+w-4,y+7]);
  }
  const wood=h.kind==='log';
  poly(ctx,wood?'#7a4a31':'#99523c',[[l+3,y],[l+w-7,y],[l+w,y+7],[l+w,y+high-6],[l+w-7,y+high],[l+3,y+high],[l,y+high-6],[l,y+6]],'#271a1a');
  for(const dx of [10,w-14]){
   box(ctx,l+dx,y+2,5,high-4,wood?'#a88354':'#d8bf9c');
   line(ctx,'#513526',1,[l+dx+3,y+1],[l+dx+3,y+high]);
  }
  ctx.fillStyle=wood?'#573728':'#6b352b';ctx.beginPath();ctx.ellipse(l+3,y+high/2,4,high/2-2,0,0,Math.PI*2);ctx.fill();
  line(ctx,'#e9ac7660',1.2,[l+9,y+4],[l+w-6,y+4]);
 }
}
function signal(ctx,x,y,time,isFinish){
 line(ctx,'#201416',6,[x,y],[x,y-57]);
 line(ctx,'#c18b5c',2,[x-1,y],[x-1,y-59]);
 if(isFinish){
  for(let r=0;r<3;r++)for(let c=0;c<5;c++){
   const px=x+1+8*c,py=y-57+7*r+Math.sin(time*3+c*.56)*2;
   poly(ctx,(r+c)%2?'#232029':'#ffebc4',[[px,py],[px+8,py],[px+8,py+7],[px,py+7]]);
  }
  return;
 }
 const pulse=.65+.35*Math.sin(time*2+x*.03);
 ctx.globalAlpha=pulse;ctx.shadowBlur=17;ctx.shadowColor='#ffa644';
 box(ctx,x-5,y-61,10,11,'#ffca6e');ctx.shadowBlur=0;ctx.globalAlpha=1;
}
function caption(ctx,label,x,y,selected,bubble){
 ctx.textAlign='center';ctx.textBaseline='middle';
 if(label){
  ctx.font='750 13px system-ui';
  const w=Math.min(158,ctx.measureText(label).width+15);
  poly(ctx,selected?'#533311ef':'#181014e3',[[x-w/2,y-9],[x+w/2+2,y-9],[x+w/2-2,y+8],[x-w/2-2,y+8]]);
  ctx.fillStyle=selected?'#ffe2a1':'#fff1df';ctx.fillText(label,x,y,w-7);
 }
 if(bubble){ctx.font='600 11px system-ui';const m=Math.min(156,ctx.measureText(bubble).width+13);
  const center=y-(label?24:0);
  box(ctx,x-m/2,center-9,m,18,'#1c1114ed');ctx.fillStyle='#f6dec1';ctx.fillText(bubble,x,center,m-8);}
}
export function createGymScene(canvas){
 const ctx=canvas.getContext('2d'),backdrop=canvas.parentElement.querySelector('#backdrop');
 const art=STAGES.map(s=>htmlImage(new URL('./art/'+s.id+'.webp',import.meta.url).href));
 const atlas=htmlImage(new URL('./art/materials.webp',import.meta.url).href);
 const segmentArt=makeGymSegmentArt(ctx,atlas);
 const props=Object.fromEntries(['truck','gate','truss','gantry'].map(name=>[name,htmlImage(new URL('./art/'+name+'.webp',import.meta.url).href)]));
 const sprites=new Map(),motion=new Map(),brushes=new Map(),impacts=[];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 atlas.addEventListener('load',()=>brushes.clear(),{once:true});
 let width=0,height=0,stageY=0,scaleCSS=1,dpr=1,camera=0,lastStage=-1,vertical=0;
 const resize=()=>{const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  scaleCSS=Math.min(rect.height/490,rect.width/340);
  height=rect.height/scaleCSS;width=rect.width/scaleCSS;stageY=(height-490)*.57;
  dpr=Math.min(devicePixelRatio||1,1.6,Math.sqrt(1030000/(rect.width*rect.height)))*scaleCSS;
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  ctx.imageSmoothingEnabled=true;
 };
 new ResizeObserver(resize).observe(canvas);
 function prepare(id){
  if(sprites.has(id))return;
  const im=htmlImage(new URL('./art/motion/'+id+'.webp?v=steady-run-1',import.meta.url).href);
  const sprite={im,custom:true};
  im.addEventListener('error',()=>{sprite.im=htmlImage(spritePath(id));sprite.custom=false;},{once:true});
  sprites.set(id,sprite);
 }
 function deck(p,x,time){
  const margin=p.profile?50:4,offset=atHeight(p,time)-p.y;
  const key=p.kind+':'+p.w+':'+p.y+':'+p.id%3+':'+p.profile;
  let cached=brushes.get(key);
  if(!cached){
   if(brushes.size>=55)brushes.delete(brushes.keys().next().value);
   const layer=document.createElement('canvas');layer.width=p.w+25;layer.height=554-p.y+margin;
   const ink=layer.getContext('2d'),template={...p,x:0,amplitude:0};
   ink.translate(11,-p.y+margin);
   if(p.profile)shapedMaterial(ink,template,atlas);else material(ink,template,0,atlas);
   brushes.set(key,cached=layer);
  }
  const left=platformX(p,time)-x-11;
  if(bridgeGone(p,time)){
   const phase=((time+p.bridge*.38)%5.8+5.8)%5.8-4.67;
   if(phase>.58)return;
   ctx.save();ctx.translate(left+p.w/2,p.y+phase*phase*225);ctx.rotate(phase*2.6);
   ctx.drawImage(cached,0,0,cached.width,Math.min(28,cached.height),-p.w/2,0,cached.width,28);ctx.restore();
  }else if(p.motion?.type==='gear'||p.motion?.type==='slide'){
   ctx.drawImage(cached,0,0,cached.width,Math.min(23,cached.height),left,p.y-margin+offset,cached.width,23);
  }else ctx.drawImage(cached,left,p.y-margin+offset);
 }
 function prop(name,x,y,w,h){
  const im=props[name];if(im.naturalWidth)ctx.drawImage(im,x,y,w,h);
 }
 function terrainArt(p,time,stage){
  if(p.rail){
   const points=(offset)=>Array.from({length:12},(_,i)=>{
    const x=p.x+(p.w/11)*i;
    return [x,surfaceHeight(p,time,x)+offset];
   });
   for(let i=11;i<p.w-6;i+=18)box(ctx,p.x+i,surfaceHeight(p,time,p.x+i)-2,4,12,'#381f18');
   line(ctx,'#372923',4,...points(0));
   line(ctx,'#d39f68',1.3,...points(-2));
  }
  if(p.profile||p.motion||bridgeGone(p,time))return;
  const y=atHeight(p,time);
  if(stage===0&&p.kind==='container'&&p.id%5===2)prop('truck',p.x+1,y+3,p.w-2,p.w*.42);
  if(['steel','wood'].includes(p.kind))prop('truss',p.x-1,y+3,p.w+2,Math.min(46,p.w*.15));
  if(stage===1&&p.kind==='concrete'&&p.id%3===1)prop('truss',p.x+9,y+26,p.w-18,24);
  if(p.belt)beltArt(ctx,p,y,time);
 }
 function paint(time,dt,players,target,self,bubbles){
  if(!width)resize();
  if(!width)return;
  const stage=target?.runner.stage??0,level=STAGES[stage],lead=target?.runner.x??96;
  const focused=target?.runner,section=segmentAt(level,lead);
  const view=Math.max(0,level.length-width),want=clamp(lead-width*.35,0,view);
  camera=lastStage!==stage||Math.abs(camera-want)>width*.86?want:camera+(want-camera)*Math.min(1,dt*8.5);
  const lift=section?.kind==='escape'?clamp((337-(focused?.y??337))*.64,0,155):0;
  vertical=lastStage!==stage?lift:vertical+(lift-vertical)*Math.min(1,dt*6);
  if(lastStage!==stage)backdrop.src=art[stage].src;
  lastStage=stage;
  const originY=stageY+vertical;
  ctx.setTransform(dpr,0,0,dpr,0,originY*dpr);
  ctx.clearRect(0,-originY,width,height);
  const bg=art[stage];
  const drawW=Math.max(width,(bg.naturalWidth/bg.naturalHeight||3)*height*1.02);
  backdrop.style.transform='translateX('+(-(drawW-width)*(view?camera/view:0)*scaleCSS).toFixed(1)+'px)';
  const onScreen=p=>platformX(p,time)+p.w>camera-45&&platformX(p,time)<camera+width+45;
  const set=new Set();
  for(let i=Math.max(0,Math.floor((camera-40)/420));i<=Math.floor((camera+width+40)/420);i++){
   for(const p of level.bins[i]||[])if(onScreen(p))set.add(p);
  }
  const visibleSegments=level.segments.filter(s=>s.end>camera-230&&s.begin<camera+width+170);
  ctx.save();ctx.translate(-camera,0);
  const racersOnStage=players.filter(p=>p.runner.stage===stage);
  const own=players.find(p=>p.id===self&&!p.bot);
  const chaseRunner=own?(own.runner.stage===stage?own.runner:null):focused;
  for(const s of visibleSegments)segmentArt.draw(s,focused,racersOnStage,camera,width,time,-originY,height,prop,chaseRunner);
  ctx.restore();
  for(const p of set)deck(p,camera,time);
  ctx.save();ctx.translate(-camera,0);
  for(const p of set)terrainArt(p,time,stage);
  for(const s of visibleSegments)segmentArt.foreground(s,camera,width);
  if(camera<280){
   prop('gantry',29,201,202,136);
   poly(ctx,'#fbbe75a8',[[93,332],[100,332],[100,338],[93,338]]);
  }
  for(const p of set)for(const h of level.hazardsByPlatform.get(p.id)||[])obstacle(ctx,h,time,atlas);
  for(const cp of level.checkpoints)if(cp.x>camera-100&&cp.x<camera+width+30){
   if(cp.platform===null){signal(ctx,cp.x,cp.y,time,false);continue;}
   prop('gate',cp.x-31,cp.y-84,62,84);
   if(!props.gate.naturalWidth)signal(ctx,cp.x,cp.y,time,false);
  }
  if(level.finish<camera+width+12)signal(ctx,level.finish,level.terrain.at(-1).y,time,true);
  ctx.restore();
  if(stage===1&&!focused?.sinking&&section?.kind!=='escape'){
   const fog=ctx.createLinearGradient(0,450,0,490);fog.addColorStop(0,'#4298a875');fog.addColorStop(1,'#112c37ed');box(ctx,0,451,width,height-451,fog);
   for(let i=0;i<Math.ceil(width/24);i++){
    const y=454+random(i+9)*29,x=i*24-frac(time*.7)*24;
    line(ctx,i%3?'#83c4c34d':'#cbe7d88a',1.5,[x,y],[x+11,y+1],[x+25,y]);
   }
  }
  const visible=players.filter(({runner:r})=>r.stage===stage&&r.x>camera-45&&r.x<camera+width+45);
  const playerView=!!own;
  const labels=[];
  visible.sort((a,b)=>Number(a.id===self)-Number(b.id===self));
  for(const p of visible){
   const r=p.runner,own=p.id===self,crowded=visible.some(o=>o!==p&&Math.abs(o.runner.x-r.x)<22&&Math.abs(o.runner.y-r.y)<15);
   const spread=crowded?(r.x<112?(p.slot-6)*9:(p.slot%5-2)*6):0;
   const x=r.x-camera+(own?0:spread),y=r.y,sprite=sprites.get(p.characterId),im=sprite?.im;
   const opacity=playerView&&!own?RIVAL_ALPHA:1;
   const size=71*castHeightRatio(p.characterId),moving=Math.abs(r.vx)>22;
   const swimming=r.sinking,holding=r.section==='ropes'&&r.grip>=0,climbing=r.climbing,cart=r.section==='cart';
   const sourcePose=swimming?{...r,ground:0,vx:r.face*155}:holding||climbing?{...r,ground:null,vy:-105}:r;
   const pose=runnerMotion(sourcePose,time,motion.get(p.id));
   motion.set(p.id,pose);
   if(pose.landedNow&&!reduced&&impacts.length<12)impacts.push({x:r.x,y:r.y,t:time,stage,opacity});
   ctx.globalAlpha=opacity*(r.recovery>.95?clamp(1-(r.recovery-.95)*1.35,.48,1):1);
   if(r.ground!==null){ctx.fillStyle='#1b1216a7';ctx.beginPath();ctx.ellipse(x,y+1,17,3,0,0,Math.PI*2);ctx.fill();}
   if(im?.naturalWidth){
    ctx.save();ctx.translate(x,cart?y-11:y);
    if(swimming){ctx.rotate(r.face*Math.PI*.44);ctx.translate(0,29);}
    if(holding)ctx.rotate(r.lean*.46);
    ctx.scale(spriteMirror(r.face),1);
    if(sprite.custom){
     const {width:cw,height:ch,columns,anchorX,anchorY,figure}=GYM_ATLAS,index=pose.index,scale=size/figure;
     ctx.drawImage(im,index%columns*cw,Math.floor(index/columns)*ch,cw,ch,-anchorX*scale,-anchorY*scale,cw*scale,ch*scale);
    }else{
     const cw=im.width/8,ch=im.height/5,scale=size/180;
     const i=r.ground===null?(r.vy<4?13:12):moving?Math.floor((time*18+p.slot)%8+8)%8:8;
     ctx.drawImage(im,i%8*cw,Math.floor(i/8)*ch,cw,ch,-100*cw/ch*scale,-194*scale,200*cw/ch*scale,200*scale);
    }
    ctx.restore();
   }else{
    ctx.fillStyle=own?'#ffcc8c':'#ebaa72';ctx.beginPath();ctx.arc(x,y-11,6,0,Math.PI*2);ctx.fill();
   }
   if(cart)segmentArt.cart(x,y,r.duck);
   if(swimming&&!reduced)for(let i=0;i<3;i++){
    const phase=frac(time*.54+i*.33);
    ctx.beginPath();ctx.arc(x-r.face*(8+30*phase),y-7-phase*15,1+phase*1.7,0,Math.PI*2);
    ctx.strokeStyle='#9cf7e5a0';ctx.lineWidth=.9;ctx.stroke();
   }
   if(moving&&!reduced&&r.ground!==null){
    ctx.fillStyle='#d7b09660';
    for(let i=1;i<=3;i++){const a=frac(time*8+i*.31),dx=x-r.face*(10+a*16);ctx.fillRect(dx,y-a*4,2+a,1);}
   }
   ctx.globalAlpha=1;
   const name=own||!playerView&&(!crowded||p.id===target?.id)?p.name:null;
   const bubble=bubbles.get(p.id)?.text;
   if(name||bubble)labels.push({name,x,y:Math.max(22-originY,y-size*(swimming?.44:r.duck?.64:1)-8),own,bubble});
  }
  for(let i=impacts.length-1;i>=0;i--){
   const mark=impacts[i],age=time-mark.t;
   if(age>.37||age<0||mark.stage!==stage){impacts.splice(i,1);continue;}
   ctx.globalAlpha=(1-age/.37)*.65*mark.opacity;
   ctx.fillStyle=stage===1?'#b6dfd9':'#e3b07f';
   for(let n=0;n<7;n++){
    const velocity=25+(n%3)*16,d=n%2?1:-1;
    ctx.fillRect(mark.x-camera+d*(3+age*velocity),mark.y-2-age*(43+(n%3)*19)+age*age*125,2,2);
   }
   ctx.globalAlpha=1;
  }
  const occupied=[];
  for(const {name,x,y,own,bubble} of labels.reverse()){
   ctx.font='750 13px system-ui';
   const nameWidth=name?ctx.measureText(name).width+19:0;
   ctx.font='600 11px system-ui';
   const bubbleWidth=bubble?ctx.measureText(bubble).width+13:0;
   const span=Math.min(158,Math.max(nameWidth,bubbleWidth));
   const mid=clamp(x,span/2+2,width-span/2-2);
   const raised=[0,19,38,57].find(offset=>!occupied.some(b=>Math.abs(mid-b.mid)<(span+b.span)/2&&Math.abs(y-offset-b.y)<(b.bubble||bubble?36:17)));
   if(raised===undefined)continue;
   occupied.push({mid,y:y-raised,span,bubble});
   caption(ctx,name,mid,y-raised,own,bubble);
  }
 }
 return {prepare,paint};
}
