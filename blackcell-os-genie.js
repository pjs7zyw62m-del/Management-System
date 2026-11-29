// Animate the existing window, never copy its DOM, iframe, or private pixels.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function genieFrames(from,to,reverse=false){
 const w=from.width,h=from.height;
 if(!(w>0&&h>0&&to.width>0&&to.height>0))return [];
 const dx=to.left+to.width/2-from.left-w/2,dy=to.top+to.height/2-from.top-h/2;
 const side=Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>w*.35?(dx<0?'left':'right'):(dy<0?'top':'bottom');
 const frames=[];
 for(let i=0;i<=16;i++){
  const t=i/16, p=t*t*(3-2*t), bend=Math.sin(Math.PI*t);
  const sx=1+(clamp(to.width/w,.015,1)-1)*p,sy=1+(clamp(to.height/h,.015,1)-1)*p;
  const points=[],other=[];
  for(let j=0;j<=12;j++){
   const y=j/12, u=side==='top'||side==='left'?1-y:y;
   const inset=32*bend*u*u,shift=clamp(dx/w,-1,1)*15*bend*Math.sin(Math.PI*y);
   if(side==='left'||side==='right'){points.push(y*100+'% '+(inset+shift)+'%');other.unshift(y*100+'% '+(100-inset+shift)+'%')}
   else{points.push((inset+shift)+'% '+y*100+'%');other.unshift((100-inset+shift)+'% '+y*100+'%')}
  }
  frames.push({offset:t,transformOrigin:'50% 50%',transform:'translate('+dx*p+'px,'+dy*p+'px) scale('+sx+','+sy+') skewX('+clamp(dx/w*8,-9,9)*bend+'deg)',clipPath:'polygon('+points.concat(other).join(',')+')',opacity:1-.12*p});
 }
 return reverse?frames.reverse().map((f,i)=>({...f,offset:i/16})):frames;
}
export function animateGenie(element,target,reverse=false){
 if(typeof element?.animate!=='function'||!target)return null;
 const frames=genieFrames(element.getBoundingClientRect(),target,reverse);
 if(!frames.length)return null;
 try{return element.animate(frames,{duration:reverse?380:450,easing:'linear',fill:'none'})}catch(_){return null}
}
