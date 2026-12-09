/* BLACKCELL Browser — self-hosted Chromium administrator pilot.
 * The remote endpoint enforces Cloudflare Access independently of this UI.
 * No external site is embedded directly, and no credentials are forwarded. */
const REMOTE='https://browser.blackcellcorp.com/';
export function mountBrowser(host,record,external,activity,options={}){
 const el=(tag,txt)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;return n};
 const root=el('section');root.className='bc-browser bc-selfhosted-browser';
 Object.assign(root.style,{display:'flex',flexDirection:'column',height:'100%',minHeight:'0',width:'100%',background:'#08090b',color:'#f1f2f4'});
 const top=el('header');Object.assign(top.style,{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'10px',padding:'10px 14px',background:'#191b1e',borderBottom:'1px solid #ffffff20'});
 const label=el('strong','BLACKCELL BROWSER');label.style.marginRight='auto';top.append(label);
 const status=el('span',options.allowed?'Hostinger · Administrator pilot':'Administrator only');Object.assign(status.style,{fontSize:'11px',color:'#bfc3c9'});top.append(status);
 const main=el('div');Object.assign(main.style,{flex:'1',minHeight:'0',display:'flex',flexDirection:'column'});
 const note=el('p');Object.assign(note.style,{padding:'9px 14px',margin:'0',fontSize:'12px',color:'#c3c6cc',borderBottom:'1px solid #ffffff12'});
 const actions=el('div');Object.assign(actions.style,{display:'flex',gap:'10px',flexWrap:'wrap',justifyContent:'center',padding:'12px'});
 const center=el('div');Object.assign(center.style,{margin:'auto',padding:'24px',maxWidth:'540px',textAlign:'center'});
 const h=el('h2','Your private cloud browser');const p=el('p',options.allowed?'Websites run on the BLACKCELL server. Sign in through Cloudflare in a separate tab first, then connect the remote display here.':'This shared browser pilot is limited to the verified corporate owner. Individual employee sessions are not available yet.');p.style.lineHeight='1.6';center.append(h,p,actions);main.append(center);root.append(top,note,main);host.append(root);external.hidden=true;
 let frame=null;
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.className='bc-browser-btn';Object.assign(b.style,{padding:'8px 12px',borderRadius:'8px',border:'1px solid #ffffff29',background:'#282b30',color:'#fff',cursor:'pointer'});b.addEventListener('click',fn);return b};
 const showHome=()=>{frame?.remove();frame=null;main.replaceChildren(center);note.textContent='Authenticate in a separate tab first. Embedded mode requires the server to allow this OS origin.'};
 if(options.allowed){
  const link=el('a','Open secure browser ↗');link.href=REMOTE;link.target='_blank';link.rel='noopener noreferrer';Object.assign(link.style,{display:'inline-flex',alignItems:'center',padding:'9px 14px',background:'#32363d',color:'#fff',borderRadius:'8px',textDecoration:'none'});actions.append(link);
  const connect=()=>{frame?.remove();frame=el('iframe');frame.title='BLACKCELL remote Chromium display';frame.referrerPolicy='no-referrer';frame.setAttribute('allow','fullscreen');Object.assign(frame.style,{border:'0',width:'100%',height:'100%',minHeight:'0',flex:'1',background:'#08090b'});main.replaceChildren(frame);frame.src=REMOTE;note.textContent='Remote display requested. If blank or refused, use Open secure browser; no login protection is bypassed.';};
  actions.append(button('Connect inside OS',connect));
  const topLink=link.cloneNode(true);topLink.textContent='Open in new tab ↗';top.append(topLink,button('Reconnect',connect),button('Close view',showHome));
  showHome();
 }else{note.textContent='No remote browser session was started.'}
 const touch=()=>activity?.();root.addEventListener('pointerdown',touch,{passive:true});record.cleanup=()=>{root.removeEventListener('pointerdown',touch);frame?.remove();frame=null;root.remove()};
}
