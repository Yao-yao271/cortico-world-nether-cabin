export const dt=1/120, floor=300;
export const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
const approach=(n,target,step)=>n+clamp(target-n,-step,step);
export const side=i=>i===0?1:-1;
export const range=(g,a,b)=>a+(b-a)*g.random();
export const player=(x,y,i)=>({x,y,ground:y,vx:0,vy:0,face:side(i),jumped:false,dash:0,cool:0,
  flash:0,think:0,aim:x,press:false});

export function burst(g,x,y,tone,text='') {
  g.effects.push({x,y,tone,text,age:0});
}

export function slide(p,control,min,max,speed) {
  const direction=Number(!!control.right)-Number(!!control.left);
  p.vx=approach(p.vx,direction*speed,dt*(direction?1600:2200));
  p.x=clamp(p.x+p.vx*dt,min,max);
  if ((p.x===min && p.vx<0)||(p.x===max && p.vx>0)) p.vx=0;
}

export function move(p,control,min,max,speed,gravity=810) {
  slide(p,control,min,max,speed);
  if (control.action && !p.press && p.y===p.ground && !p.cool) {
    p.vy=-332;
    p.jumped=true;
  }
  p.press=!!control.action;
  p.vy+=dt*gravity;
  p.y=Math.min(p.ground,p.y+dt*p.vy);
  if (p.y>=p.ground) { p.vy=0;p.jumped=false; }
}

export const steer=(p,x,action=false)=>({left:p.x>x+7,right:p.x<x-7,action});
