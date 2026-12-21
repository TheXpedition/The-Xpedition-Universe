import {measuredSkeleton} from './apocalypse-cast-pivots.mjs';
// Texture skinning of the supplied illustration. No replacement faces or flat-color limbs.
// Source-space pivots are measured per character, rather than centered on cropped PNGs.
const p=(x,y)=>({x,y}),lerp=(a,b,t)=>a+(b-a)*t,clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
export function castSkeleton(id,w,h){return measuredSkeleton(id,w,h);}
const length=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y),add=(a,b)=>p(a.x+b.x,a.y+b.y),rotate=(root,angle,n)=>p(root.x+Math.cos(angle)*n,root.y+Math.sin(angle)*n);
function solve(root,end,a,b,sourceRoot,sourceKnee,sourceEnd){const distance=clamp(length(root,end),Math.abs(a-b)+.01,a+b-.01),theta=Math.atan2(end.y-root.y,end.x-root.x),cross=(sourceKnee.x-sourceRoot.x)*(sourceEnd.y-sourceRoot.y)-(sourceKnee.y-sourceRoot.y)*(sourceEnd.x-sourceRoot.x),delta=Math.acos(clamp((a*a+distance*distance-b*b)/(2*a*distance),-1,1)),joint=rotate(root,theta+(cross>0?-1:1)*delta,a);return {root,joint,end:rotate(root,theta,distance)};}
const matrix=(a,b,x,y)=>{const angle=Math.atan2(y.y-x.y,y.x-x.x)-Math.atan2(b.y-a.y,b.x-a.x),c=Math.cos(angle),s=Math.sin(angle);return {a:c,b:s,c:-s,d:c,e:x.x-c*a.x+s*a.y,f:x.y-s*a.x-c*a.y};};
const apply=(v,m)=>p(m.a*v.x+m.c*v.y+m.e,m.b*v.x+m.d*v.y+m.f);
export function castPose(m,{phase=0,moving=false,seated=0,reaction='',time=0,chair=false}={}){
 const stride=moving?Math.sin(phase)*m.h*.016:0,bob=moving?-Math.abs(Math.sin(phase))*m.h*.005:Math.sin(time*1.4)*m.h*.001,seatDrop=chair?m.knees[0].y-m.hips[0].y:m.h*.08,offset=p(0,bob+seated*seatDrop),body={a:1,b:0,c:0,d:1,e:0,f:offset.y},bones=[],legs=[],arms=[];
 for(let i=0;i<2;i++){const srcRoot=m.hips[i],srcKnee=m.knees[i],srcEnd=m.ankles[i],root=add(srcRoot,offset),step=i?stride:-stride,lift=moving?Math.max(0,Math.cos(phase+(i?0:Math.PI)))*m.h*.008:0,end=p(srcEnd.x+step+seated*m.h*.12,srcEnd.y-lift-seated*m.h*.025),upper=length(srcRoot,srcKnee),shinLength=length(srcKnee,srcEnd),chairKnee=p(srcRoot.x+upper,srcRoot.y+seatDrop),leg=chair&&seated?{root,joint:p(lerp(srcKnee.x,chairKnee.x,seated),lerp(srcKnee.y+bob,chairKnee.y+bob,seated)),end:p(lerp(srcEnd.x,chairKnee.x,seated),lerp(srcEnd.y+bob,chairKnee.y+shinLength+bob,seated))}:solve(root,end,upper,shinLength,srcRoot,srcKnee,srcEnd);legs.push(leg);bones.push({kind:'leg',side:i,from:srcRoot,to:srcKnee,transform:matrix(srcRoot,srcKnee,leg.root,leg.joint)},{kind:'leg',side:i,from:srcKnee,to:srcEnd,transform:matrix(srcKnee,srcEnd,leg.joint,leg.end)});
 const shoulder=m.shoulders[i],elbow=m.elbows[i],wrist=m.wrists[i],armRoot=add(shoulder,offset),swing=moving?Math.sin(phase+(i?Math.PI:0))*.055:0,raised=['celebrate','farewell','surprise'].includes(reaction)?(i?-1:1)*.65:0,angle=Math.atan2(elbow.y-shoulder.y,elbow.x-shoulder.x)+swing+raised,joint=rotate(armRoot,angle,length(shoulder,elbow)),lower=Math.atan2(wrist.y-elbow.y,wrist.x-elbow.x)+swing*.65+(['clap','angry'].includes(reaction)?(i?.35:-.35):0),armEnd=rotate(joint,lower,length(elbow,wrist)),arm={root:armRoot,joint,end:armEnd};arms.push(arm);bones.push({kind:'arm',side:i,from:shoulder,to:elbow,transform:matrix(shoulder,elbow,armRoot,joint)},{kind:'arm',side:i,from:elbow,to:wrist,transform:matrix(elbow,wrist,joint,armEnd)});
 }return {body,bones,legs,arms,seated};
}
function distance(v,a,b){const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((v.x-a.x)*dx+(v.y-a.y)*dy)/(dx*dx+dy*dy));return Math.hypot(v.x-a.x-dx*t,v.y-a.y-dy*t);}
function skin(v,m,pose){
 const base=apply(v,pose.body),t=clamp((v.y-m.shoulderY)/(m.hipY-m.shoulderY)),left=lerp(m.shoulders[0].x,m.hips[0].x,t)-m.w*.06,right=lerp(m.shoulders[1].x,m.hips[1].x,t)+m.w*.06;
 let kind='';if(v.y>m.shoulderY&&v.y<Math.max(...m.wrists.map(q=>q.y))+m.h*.13&&(v.x<left||v.x>right))kind='arm';else if(v.y>m.hipY-m.h*.008)kind='leg';if(!kind)return base;
 const centerAt=side=>{const roots=kind==='leg'?m.hips:m.shoulders,joints=kind==='leg'?m.knees:m.elbows,ends=kind==='leg'?m.ankles:m.wrists;const a=v.y<joints[side].y?roots[side]:joints[side],b=v.y<joints[side].y?joints[side]:ends[side];return lerp(a.x,b.x,clamp((v.y-a.y)/(b.y-a.y)));};
 const middle=(centerAt(0)+centerAt(1))/2,blend=clamp((v.x-middle+m.w*.015)/(m.w*.03)),point=side=>{const chain=pose.bones.filter(b=>b.kind===kind&&b.side===side),joint=chain[0].to,j=clamp((v.y-joint.y+m.h*.018)/(m.h*.036)),a=apply(v,chain[0].transform),b=apply(v,chain[1].transform);return p(lerp(a.x,b.x,j),lerp(a.y,b.y,j));},a=point(0),b=point(1),weight=kind==='leg'?clamp((v.y-m.hipY+m.h*.008)/(m.h*.035)):clamp((v.y-m.shoulderY)/(m.h*.04));
 return p(lerp(base.x,lerp(a.x,b.x,blend),weight),lerp(base.y,lerp(a.y,b.y,blend),weight));
}

function triangle(ctx,image,a,b,c,x,y,z,offset={x:0,y:0}){const den=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);if(Math.abs(den)<.0001)return;const A=((y.x-x.x)*(c.y-a.y)-(z.x-x.x)*(b.y-a.y))/den,C=((z.x-x.x)*(b.x-a.x)-(y.x-x.x)*(c.x-a.x))/den,B=((y.y-x.y)*(c.y-a.y)-(z.y-x.y)*(b.y-a.y))/den,D=((z.y-x.y)*(b.x-a.x)-(y.y-x.y)*(c.x-a.x))/den;if(Math.abs(A*D-B*C)<.01)return;ctx.save();ctx.beginPath();const center=p((x.x+y.x+z.x)/3,(x.y+y.y+z.y)/3);for(const [i,q]of [x,y,z].entries()){const d=length(center,q)||1,ex=q.x+(q.x-center.x)/d*2.0,ey=q.y+(q.y-center.y)/d*2.0;i?ctx.lineTo(ex,ey):ctx.moveTo(ex,ey);}ctx.closePath();ctx.clip();ctx.transform(A,B,C,D,x.x-A*a.x-C*a.y,x.y-B*a.x-D*a.y);ctx.drawImage(image,offset.x,offset.y);ctx.restore();}
function drawContinuousSkin(ctx,image,m,pose){
 const columns=24,rows=64,source=[],target=[];
 for(let j=0;j<=rows;j++){const a=[],b=[];for(let i=0;i<=columns;i++){const v=p(i*m.w/columns,j*m.h/rows);a.push(v);b.push(skin(v,m,pose));}source.push(a);target.push(b);}
 for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){triangle(ctx,image,source[j][i],source[j][i+1],source[j+1][i],target[j][i],target[j][i+1],target[j+1][i]);triangle(ctx,image,source[j][i+1],source[j+1][i+1],source[j+1][i],target[j][i+1],target[j+1][i+1],target[j+1][i]);}
}
export function drawCastRig(ctx,image,{id,x=0,y=0,height=200,phase=0,moving=false,seated=0,reaction='',time=0,bones=false,staticPose=false,skeleton=null,chair=false}={}){
 const m=skeleton||castSkeleton(id,image.width,image.height),scale=height/(m.ground-m.top),pose=castPose(m,{phase,moving,seated,reaction,time,chair});ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.translate(-m.center,-m.ground);
 if(staticPose||!moving&&!seated&&!reaction&&!time)ctx.drawImage(image,0,0);else if(!moving&&!seated&&!reaction){ctx.translate(0,pose.body.f);ctx.drawImage(image,0,0);}else drawContinuousSkin(ctx,image,m,pose);
 if(bones){ctx.strokeStyle='#71f3df';ctx.fillStyle='#ffad42';ctx.lineWidth=m.h/350;for(const limb of [...pose.legs,...pose.arms]){ctx.beginPath();ctx.moveTo(limb.root.x,limb.root.y);ctx.lineTo(limb.joint.x,limb.joint.y);ctx.lineTo(limb.end.x,limb.end.y);ctx.stroke();for(const v of [limb.root,limb.joint,limb.end]){ctx.beginPath();ctx.arc(v.x,v.y,m.h/180,0,Math.PI*2);ctx.fill();}}}ctx.restore();return m;
}

function raceFoot(t){
 const keys=[[0,-.14,0],[.22,-.015,0],[.43,.142,-.012],[.63,.105,-.154],[.83,-.07,-.118],[1,-.14,0]];
 const i=keys.findIndex((key,index)=>index&&t<=key[0]);
 const [a,x0,y0]=keys[i-1],[b,x1,y1]=keys[i];
 const u=(t-a)/(b-a),ease=u*u*(3-2*u);
 return [lerp(x0,x1,ease),lerp(y0,y1,ease)];
}

function racePose(m,action,t){
 const stride=2*Math.PI*t;
 const stance={
  idle:[Math.sin(stride)*.012,Math.sin(stride)*.01],
  run:[-.20,.022-Math.cos(stride*2)*.0065],
  jump:[lerp(-.18,.055,t),.023+Math.sin(Math.PI*t)*.037],
  land:[-.19*Math.sin(Math.PI*t),.102*Math.sin(Math.PI*t)],
  recover:[-.21*(1-t),.11*(1-t)],
  finish:[.04*Math.sin(stride),.022*Math.sin(stride)],
  crouch:[-.80,.33-Math.cos(stride*2)*.012]
 }[action];
 const [lean,drop]=stance,cs=Math.cos(lean),sn=Math.sin(lean),h=m.h;
 const body={a:cs,b:sn,c:-sn,d:cs,e:m.center-cs*m.center+sn*m.hipY,f:m.hipY-sn*m.center-cs*m.hipY+h*drop};
 const bones=[];
 function attach(kind,side,source,posed){
  bones.push({kind,side,to:source[1],transform:matrix(source[0],source[1],posed[0],posed[1])},
   {kind,side,to:source[2],transform:matrix(source[1],source[2],posed[1],posed[2])});
 }
 for(let side=0;side<2;side++){
  const leg=[m.hips[side],m.knees[side],m.ankles[side]],hip=apply(leg[0],body);
  const cycle=(t+side*.5)%1,front=side===0;
  let foot=[0,0];
  if(action==='run')foot=raceFoot(cycle);
  if(action==='jump')foot=front?[-.14+.095*t,-.025-.105*Math.sin(Math.PI*t)]:[.115-.067*t,-.155+.11*t];
  if(action==='land')foot=[(front?-.045:.045)*Math.sin(Math.PI*t),0];
  if(action==='recover')foot=[(front?-.06:.08)*(1-t),0];
  if(action==='crouch')foot=[Math.sin(cycle*2*Math.PI)*.067,-Math.max(0,Math.cos(cycle*2*Math.PI))*.043];
  const end=p(leg[2].x+foot[0]*h,leg[2].y+foot[1]*h);
  const upper=length(leg[0],leg[1]),lower=length(leg[1],leg[2]);
  const d=clamp(length(hip,end),Math.abs(upper-lower)+.01,upper+lower-.01),theta=Math.atan2(end.y-hip.y,end.x-hip.x);
  const natural=action==='idle'||action==='finish';
  const bend=Math.acos(clamp((upper*upper+d*d-lower*lower)/(2*upper*d),-1,1));
  const position=natural?solve(hip,end,upper,lower,leg[0],leg[1],leg[2]):{joint:rotate(hip,theta+bend,upper),end:rotate(hip,theta,d)};
  attach('leg',side,leg,[hip,position.joint,position.end]);

  const arm=[m.shoulders[side],m.elbows[side],m.wrists[side]],shoulder=apply(arm[0],body);
  const upperAngle=Math.atan2(arm[1].y-arm[0].y,arm[1].x-arm[0].x);
  const lowerAngle=Math.atan2(arm[2].y-arm[1].y,arm[2].x-arm[1].x);
  let a=upperAngle+lean,b=lowerAngle+lean;
  if(action==='run'){
   const drive=-Math.cos(2*Math.PI*cycle);
   a=Math.PI/2+drive*.87;
   b=a+.92+.19*drive;
  }else if(action==='jump'){
   a=(front?2.74:.87)+(front?-.59:.54)*t;
   b=(front?3.47:1.92)+(front?-.41:.65)*t;
  }else if(action==='land'||action==='recover'){
   const force=action==='land'?Math.sin(Math.PI*t):1-t;
   a+=force*(front?.85:-.64);b+=force*(front?1.07:.64);
  }else if(action==='crouch'){
   a=front?1.55+.14*Math.sin(stride):1.02-.13*Math.sin(stride);
   b=front?2.82:2.44;
  }else if(action==='finish'){
   a=(front?2.84:.33)+(front?.13:-.13)*Math.sin(stride);
   b=front?4.37:-.98;
  }
  const elbow=rotate(shoulder,a,length(arm[0],arm[1])),wrist=rotate(elbow,b,length(arm[1],arm[2]));
  attach('arm',side,arm,[shoulder,elbow,wrist]);
 }
 return {body,bones};
}

const athleticParts=new WeakMap();
function athleteParts(image,m){
 if(athleticParts.has(image))return athleticParts.get(image);
 const width=image.width,height=image.height,source=document.createElement('canvas');
 source.width=width;source.height=height;
 const read=source.getContext('2d',{willReadFrequently:true});
 read.drawImage(image,0,0);
 const pixels=read.getImageData(0,0,width,height);
 const names=['body','leg00','leg01','leg10','leg11','arm00','arm01','arm10','arm11'];
 const parts=Object.fromEntries(names.map(name=>[name,read.createImageData(width,height)]));
 const copy=(name,i,strength=1)=>{
  const dst=parts[name].data,src=pixels.data;
  dst[i]=src[i];dst[i+1]=src[i+1];dst[i+2]=src[i+2];dst[i+3]=Math.max(dst[i+3],src[i+3]*strength);
 };
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;
  if(pixels.data[i+3]===0)continue;
  const at=p(x,y),torso=clamp((y-m.shoulderY)/(m.hipY-m.shoulderY));
  const left=lerp(m.shoulders[0].x,m.hips[0].x,torso)-width*.035;
  const right=lerp(m.shoulders[1].x,m.hips[1].x,torso)+width*.035;
  const armSide=x<left?0:x>right?1:-1;
  let kind,side,root,joint,end;
  if(armSide>=0&&y>m.shoulderY&&y<m.wrists[armSide].y+height*.06&&
   Math.min(distance(at,m.shoulders[armSide],m.elbows[armSide]),distance(at,m.elbows[armSide],m.wrists[armSide]))<height*.067){
   kind='arm';side=armSide;root=m.shoulders[side];joint=m.elbows[side];end=m.wrists[side];
  }else if(y>m.hipY+height*.025){
   const t=clamp((y-m.hipY)/(m.knees[0].y-m.hipY));
   const a=lerp(m.hips[0].x,m.knees[0].x,t),b=lerp(m.hips[1].x,m.knees[1].x,t);
   side=x<(a+b)/2?0:1;
   kind='leg';root=m.hips[side];joint=m.knees[side];end=m.ankles[side];
  }else{copy('body',i);continue;}
  const key=kind+side;
  const yJoin=joint.y+(x-joint.x)*(root.x-end.x)/(end.y-root.y||1)*.25;
  const overlap=height*(kind==='leg'?.027:.024);
  copy(key+(y<yJoin?'0':'1'),i);
  if(Math.abs(y-yJoin)<overlap)copy(key+(y<yJoin?'1':'0'),i,clamp(1.2-Math.abs(y-yJoin)/overlap));
  if(y<root.y+height*(kind==='arm'?.054:.061))copy('body',i,clamp(2-(y-root.y)/(height*.04)));
 }
 const canvasFor=data=>{
  const layer=document.createElement('canvas');layer.width=width;layer.height=height;
  layer.getContext('2d').putImageData(data,0,0);return layer;
 };
 const output=Object.fromEntries(Object.entries(parts).map(([key,data])=>[key,canvasFor(data)]));
 athleticParts.set(image,output);
 return output;
}

// Used to bake layered athletic animation. The race only draws the baked atlas.
export function drawGymCastFrame(ctx,image,model,action,phase,{x,y,height}){
 const scale=height/(model.ground-model.top),pose=racePose(model,action,phase);
 ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.translate(-model.center,-model.ground);
 const draw=(sprite,m)=>{
  ctx.save();ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);ctx.drawImage(sprite,0,0);ctx.restore();
 };
 if(action==='idle'){draw(image,pose.body);}
 else{
  const parts=athleteParts(image,model);
  const pair=(kind,side)=>{
   const [top,base]=pose.bones.filter(b=>b.kind===kind&&b.side===side);
   draw(parts[kind+side+'1'],base.transform);draw(parts[kind+side+'0'],top.transform);
  };
  pair('arm',1);pair('leg',1);pair('leg',0);draw(parts.body,pose.body);pair('arm',0);
 }
 ctx.restore();
}
