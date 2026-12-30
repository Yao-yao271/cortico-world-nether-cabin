export const ink='#392744', cream='#fff7ce', gold='#ffcd58', night='#212541';
export const round=Math.round, sin=Math.sin, cos=Math.cos;
export const box=(c,x,y,w,h,color)=>{
  c.fillStyle=color;
  c.fillRect(round(x),round(y),round(w),round(h));
};
export function disk(c,x,y,r,color,stretch=1){
  for(let j=-r;j<=r;j++){
    const w=round(Math.sqrt(r*r-j*j)*stretch);
    box(c,x-w,y+j,1+w*2,1,color);
  }
}
export function glow(c,x,y,r,color){
  const fill=c.createRadialGradient(x,y,0,x,y,r);
  fill.addColorStop(0,color+'95');
  fill.addColorStop(1,color+'00');
  box(c,x-r,y-r,r*2,r*2,fill);
}
export function sky(c,top,middle,horizon){
  const fill=c.createLinearGradient(0,0,0,134);
  fill.addColorStop(0,top);
  fill.addColorStop(.62,middle);
  fill.addColorStop(1,horizon);
  box(c,0,0,360,180,fill);
}
export function sparkle(c,x,y,r,color=cream){
  box(c,x-r,y,2*r+1,1,color);
  box(c,x,y-r,1,2*r+1,color);
  box(c,x,y,1,1,'#fffffa');
}
export function cloud(c,x,y,k,color,edge){
  for(const [a,b,w,h] of [[1,-2,42,3],[6,-6,30,5],[11,-10,15,5],[15,-12,8,2],[21,-8,10,4],[40,-4,6,2],[48,2,8,1],[-7,0,5,1]]){
    box(c,x+a*k,y+b*k,w*k,h*k,color);
  }
  box(c,x+3*k,y,38*k,2*k,edge);
  box(c,x+10*k,y+2*k,23*k,k,edge);
}
export function hill(c,height,wave,phase,base,cap){
  for(let x=0;x<360;x+=2){
    const y=height+wave*(.7*sin(x/28+phase)+.28*cos(x/16+phase*3)+.19*sin(x/7));
    box(c,x,y,2,180-y,base);
    box(c,x,y,2,2,cap);
  }
}
export function fir(c,x,y,h,color){
  box(c,x-1,y-h,2,h,color);
  for(let i=0;i<5;i++){
    const d=(i+1)*h/25;
    box(c,x-d,y-h+i*h*.155,d*2,h*.145+2,color);
  }
}
