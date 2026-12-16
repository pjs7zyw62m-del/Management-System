/* BLACKCELL OS: explicit, plain-text-only hyperlink rendering. No automatic network requests. */
(function(){
"use strict";
function parts(value){
 const text=String(value??""),parts=[];let cursor=0;
 const pattern=/(^|[\s([{<"'“‘])((?:https?:\/\/|www\.)[^\s<>"'\\\x60\u0000-\u001f\u007f]+)/gi;
 for(const match of text.matchAll(pattern)){
  const start=match.index+match[1].length;
  let label=match[2];
  while(label){
   const last=label.at(-1),pair={")":"(","]":"[","}":"{"}[last];
   if(/[.,;:!?…]/.test(last)||(pair&&label.split(last).length>label.split(pair).length))label=label.slice(0,-1);
   else break;
  }
  if(!label)continue;
  let url;try{url=new URL(/^www\./i.test(label)?"https://"+label:label)}catch(_){continue}
  if(!["http:","https:"].includes(url.protocol)||!url.hostname||url.username||url.password)continue;
  if(start>cursor)parts.push({text:text.slice(cursor,start)});
  parts.push({text:label,href:url.href});cursor=start+label.length;
 }
 if(cursor<text.length)parts.push({text:text.slice(cursor)});
 return parts;
}
function anchor(part,doc=document){
 const a=doc.createElement("a");a.className="bc-auto-link";a.textContent=part.text;a.href=part.href;a.target="_blank";a.rel="noopener noreferrer";
 a.addEventListener("click",e=>e.stopPropagation());return a;
}
function render(el){
 if(!el||el.childElementCount)return el;
 const tokens=parts(el.textContent);
 if(!tokens.some(p=>p.href))return el;
 const doc=el.ownerDocument;
 el.replaceChildren(...tokens.map(p=>p.href?anchor(p,doc):doc.createTextNode(p.text)));return el;
}
function escape(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c])}
function html(value){return parts(value).map(p=>p.href?'<a class="bc-auto-link" href="'+escape(p.href)+'" target="_blank" rel="noopener noreferrer">'+escape(p.text)+'</a>':escape(p.text)).join("")}
globalThis.BLACKCELL_LINKS=Object.freeze({parts,anchor,render,html});
})();
