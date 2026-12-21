export const GYM_ATLAS=Object.freeze({columns:8,width:112,height:124,anchorX:56,anchorY:114,figure:96});
export const GYM_MOTIONS=Object.freeze({
 idle:{first:0,count:8,loop:true},
 run:{first:8,count:16,loop:true},
 jump:{first:24,count:12},
 land:{first:36,count:7},
 recover:{first:43,count:8},
 finish:{first:51,count:8,loop:true},
 crouch:{first:59,count:10,loop:true}
});

const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
const frameAt=(action,value)=>{
 const {first,count,loop}=GYM_MOTIONS[action];
 return first+Math.min(count-1,Math.floor((loop?value-Math.floor(value):clamp(value,0,1))*count));
};
export function runnerMotion(runner,clock,previous){
 const grounded=runner.ground!==null,air=!grounded;
 const seconds=previous?clamp(clock-previous.clock,0,.05):0;
 let stride=previous?.stride??0,landed=previous?.landed??-Infinity;
 const landedNow=grounded&&previous?.air&&previous.stage===runner.stage&&previous.falls===runner.falls;
 if(landedNow)landed=clock;
 if(!grounded||previous?.stage!==runner.stage||previous?.falls!==runner.falls)landed=-Infinity;
 const speed=Math.abs(runner.vx);
 if(speed>18)stride+=seconds*(runner.duck?1.15+speed*.008:1.02+speed*.0052);
 const after=clock-landed;
 let action,value;
 if(runner.finishedAt!==null){action='finish';value=(clock-runner.finishedAt)*.85;}
 else if(runner.recovery>.7){action='recover';value=(1.3-runner.recovery)/.6;}
 else if(air){action='jump';value=(runner.vy+430)/870;}
 else if(runner.duck){action='crouch';value=Math.abs(runner.vx)>18?stride*.86:.15;}
 else if(after<.24){action='land';value=after/.24;}
 else if(Math.abs(runner.vx)>18){action='run';value=stride;}
 else{action='idle';value=clock*.64;}
 return {clock,stride,air,landed,stage:runner.stage,falls:runner.falls,landedNow,action,index:frameAt(action,value)};
}
