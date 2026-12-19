import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {chromium} from 'playwright-core';
import {GYM_CAST} from '../public/juegos/gym-camila/course.mjs';
import {GYM_ATLAS,GYM_MOTIONS} from '../public/juegos/gym-camila/motion.mjs';

const root=path.resolve(import.meta.dirname,'..');
const output=path.join(root,'public/juegos/gym-camila/art/motion');
const moduleNames=['apocalypse-cast-rig.mjs','apocalypse-cast-pivots.mjs'];
const browserBinary=process.env.GYM_CHROMIUM||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined);
const cast=process.env.GYM_CHARACTER?GYM_CAST.filter(id=>id===process.env.GYM_CHARACTER):GYM_CAST;
if(!cast.length)throw Error('Personaje de Gym Camila desconocido.');
const source=new Map();
for(const id of cast){
 const file='public/juegos/cast-apocalypse/'+id+'-alpha.png';
 const png=await readFile(path.join(root,file)).catch(error=>{
  if(error.code!=='ENOENT')throw error;
  return execFileSync('git',['show','HEAD:'+file],{cwd:root,maxBuffer:32*1024*1024});
 });
 source.set(id,await sharp(png).resize({height:280,withoutEnlargement:true}).png().toBuffer());
}
const server=createServer(async(req,res)=>{
 const key=req.url.slice(1);
 if(!key){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Gym Camila sprite builder</title>');}
 else if(source.has(key)){res.setHeader('Content-Type','image/png');res.end(source.get(key));}
 else if(moduleNames.includes(key)){
  res.setHeader('Content-Type','text/javascript');res.end(await readFile(path.join(root,'public/juegos',key)));
 }else{res.writeHead(404);res.end();}
});
let browser;
try{
 await mkdir(output,{recursive:true});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 browser=await chromium.launch({executablePath:browserBinary,headless:true});
 const page=await browser.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port);
 for(const characterId of cast){
  const png=await page.evaluate(async({id,atlas,motions})=>{
   const {castSkeleton,drawGymCastFrame}=await import('/apocalypse-cast-rig.mjs');
   const image=new Image();image.src='/'+id;await image.decode();
   const rig=castSkeleton(id,image.width,image.height),sheet=document.createElement('canvas');
   const {width,height,columns}=atlas,total=Object.values(motions).reduce((n,clip)=>n+clip.count,0);
   sheet.width=columns*width;sheet.height=Math.ceil(total/columns)*height;
   const ctx=sheet.getContext('2d');
   for(const [name,{first,count,loop}] of Object.entries(motions))for(let n=0;n<count;n++){
    const i=first+n,x=i%columns*width,y=Math.floor(i/columns)*height;
    ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();
    drawGymCastFrame(ctx,image,rig,name,n/(count-(loop?0:1)),{x:x+atlas.anchorX,y:y+atlas.anchorY,height:atlas.figure});
    ctx.restore();
   }
   return sheet.toDataURL('image/png').split(',')[1];
  },{id:characterId,atlas:GYM_ATLAS,motions:GYM_MOTIONS});
  const {size}=await sharp(Buffer.from(png,'base64')).webp({quality:83,effort:5}).toFile(path.join(output,characterId+'.webp'));
  process.stdout.write(characterId+' '+size+' B\n');
 }
}finally{
 await browser?.close();
 server.close();
}
