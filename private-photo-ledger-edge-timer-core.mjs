// Pure projection. The server owns all awards and consent; this is display only.
export function edgeProjection(state, elapsedSeconds=0){
 const elapsed=Math.max(0,Math.min(8,Number(elapsedSeconds)||0));
 const remaining=Math.max(0,Number(state?.remaining_seconds)||0);
 const total=Math.max(0,Number(state?.total_added_seconds)||0);
 if(state?.status!=='active')return {remaining:0,total};
 return state.photo_active
  ?{remaining:Math.floor(remaining+elapsed),total:Math.floor(total+elapsed)}
  :{remaining:Math.ceil(Math.max(0,remaining-elapsed)),total:Math.floor(total)};
}
export function edgeTime(seconds){
 const v=Math.max(0,Math.floor(Number(seconds)||0));
 return [Math.floor(v/3600),Math.floor(v/60)%60,v%60].map(x=>String(x).padStart(2,'0')).join(':');
}

export function customEdgeSeconds(minutes, seconds){
 const m=String(minutes),s=String(seconds);
 if(!/^\d{1,3}$/.test(m)||!/^\d{1,2}$/.test(s))return null;
 const a=Number(m),b=Number(s),total=a*60+b;
 return a<=120&&b<=59&&total>=1&&total<=7200?total:null;
}
