/* BLACKCELL War Room — public conflict research, no operational tracking. */
const ART=new URL('./assets/war-room/',import.meta.url);
const CFR='https://www.cfr.org/global-conflict-tracker', UCDP='https://ucdp.uu.se/', UN='https://news.un.org/en/';
const WATCH=[
 {id:'ukraine',title:'Russia – Ukraine war',region:'Europe & Eurasia',type:'Interstate war',flag:'🇺🇦',x:56.847,y:18.573,terms:/ukrain|russia/i},
 {id:'israel-palestine',title:'Israeli–Palestinian conflict',region:'Middle East',type:'Armed conflict',flag:'🌐',x:58.605,y:28.91,terms:/gaza|palestin|israel/i},
 {id:'sudan',title:'Sudan civil war',region:'Africa',type:'Civil war',flag:'🇸🇩',x:57.81,y:39.741,terms:/sudan/i},
 {id:'myanmar',title:'Myanmar conflict',region:'Asia',type:'Civil war',flag:'🇲🇲',x:74.596,y:35.721,terms:/myanmar|burma/i},
 {id:'drc',title:'DR Congo conflict',region:'Africa',type:'Armed conflict',flag:'🇨🇩',x:56.083,y:52.064,terms:/congo|drc/i},
 {id:'armenia',title:'Armenia–Azerbaijan tensions',region:'Europe & Eurasia',type:'Territorial dispute',flag:'🌐',x:60.564,y:23.692,terms:/armenia|azerbaijan/i},
 {id:'haiti',title:'Violence in Haiti',region:'Americas',type:'Criminal violence',flag:'🇭🇹',x:31.186,y:37.053,terms:/haiti/i},
 {id:'yemen',title:'Conflict in Yemen and the Red Sea',region:'Middle East',type:'Armed conflict',flag:'🇾🇪',x:62.496,y:39.741,terms:/yemen|red sea/i}
];
const style=`
.shell[data-view=warroom]>.main>.hero,.shell[data-view=warroom] .dominion-section-intro,.shell[data-view=warroom] #countriesPanel,.shell[data-view=warroom] #tabs,.shell[data-view=warroom] #cards,.shell[data-view=warroom] .country-banner,.shell[data-view=warroom] #directoryTabs,.shell[data-view=warroom]>.main>p.notice{display:none!important}
.shell[data-view=warroom] .workspace{display:block;margin:0;padding:0 14px 24px;min-width:0}
.shell[data-view=warroom] .workspace>.panel{border:0;background:none;padding:0;box-shadow:none;min-width:0}
.shell[data-view=warroom] #directory{display:block;padding:0}
@media(min-width:1000px){.shell[data-view=warroom][data-experience=owner]:not(.ud-is-watching){grid-template-columns:15.5% minmax(0,1fr)}}
.bc-war{color:#f4f4f5;font-family:inherit;display:grid;gap:12px;margin:8px 0;min-width:0}
.bc-war *{box-sizing:border-box}
.bc-war button,.bc-war select{font:inherit;color:inherit;cursor:pointer}
.bc-war h1,.bc-war h2,.bc-war h3,.bc-war p{margin:0}
.bc-war a{color:#e2e2e5;text-decoration:none}
.bc-war a:hover{color:#ff6b75}
.bc-war .wr-panel{border:1px solid #ffffff26;border-radius:11px;background:linear-gradient(145deg,#191c20,#0a0c0e);overflow:hidden;min-width:0;padding:12px}
.bc-war .wr-top{display:grid;grid-template-columns:minmax(0,3fr) minmax(225px,1fr);gap:10px}
.bc-war .wr-hero{position:relative;isolation:isolate;overflow:hidden;min-height:310px;padding:19px 20px;display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-end;border:1px solid #ffffff1d;border-radius:9px;background:radial-gradient(ellipse at 80% 20%,#4b3432,#111318 55%,#08090b)}
.bc-war .wr-hero-image{position:absolute;z-index:-2;inset:0 0 0 auto;width:74%;height:100%;object-fit:cover;object-position:center top}
.bc-war .wr-hero:after{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(90deg,#07080bf5,#090b0cd0 26%,#090a0b16 70%),linear-gradient(0deg,#08090bdc,transparent 45%)}
.bc-war .wr-eyebrow{align-self:flex-start;margin-bottom:auto;background:linear-gradient(90deg,#a30e20,#4b1420aa);border:1px solid #df304b88;padding:7px 11px;border-radius:6px;font-size:11px;letter-spacing:.08em;font-weight:700;text-transform:uppercase}
.bc-war h1{font-size:clamp(26px,3cqw,48px);font-weight:850;line-height:.98;letter-spacing:-.035em;text-transform:uppercase;text-shadow:0 2px 10px #000}
.bc-war .wr-sub{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#d2d2d6;margin-top:9px}
.bc-war .wr-hero p{font-size:12px;max-width:360px;color:#d9d9de;line-height:1.5;margin-top:8px}
.bc-war .wr-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:15px}
.bc-war .wr-action,.bc-war .wr-actions a{background:linear-gradient(#26292d,#121416);border:1px solid #ffffff30;border-radius:6px;padding:8px 12px;font-size:11px;font-weight:650;color:white;text-align:center}
.bc-war .wr-primary{background:linear-gradient(#ba2034,#7e0d20)!important;border-color:#df4c60!important}
.bc-war .wr-disclaimer{font-size:10px;color:#c4c4c9;position:absolute;bottom:5px;right:7px}
.bc-war .wr-side{display:grid;gap:10px}
.bc-war .wr-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
.bc-war h2{font-size:clamp(17px,1.8cqw,25px);font-weight:780;letter-spacing:-.025em;text-transform:uppercase}
.bc-war h2:before,.bc-war h3:before{content:'//';color:#dc3046;letter-spacing:-.13em;font-style:italic;margin-right:9px;font-weight:900}
.bc-war h3{font-size:13px;text-transform:uppercase}
.bc-war .wr-meta{display:grid;gap:4px;margin-top:10px}
.bc-war .wr-meta-row{display:flex;justify-content:space-between;gap:6px;border-bottom:1px solid #ffffff0d;padding:5px 0;font-size:11px;color:#a8aab1}
.bc-war .wr-meta-row strong{color:#e9e9ed;text-align:right}
.bc-war .wr-source{display:flex;gap:10px;align-items:center;border:1px solid #ffffff16;border-radius:6px;padding:8px;margin-top:7px;font-size:11px}
.bc-war .wr-source b{font-size:17px;color:#f04b60;min-width:44px}
.bc-war .wr-source small{display:block;color:#a7a9b2;font-size:10px;margin-top:3px}
.bc-war .wr-middle{display:grid;grid-template-columns:minmax(0,2fr) minmax(225px,1fr);gap:10px}
.bc-war .wr-map{position:relative;aspect-ratio:720/290;background:#0b1620;border:1px solid #ffffff20;border-radius:9px;margin-top:10px;overflow:hidden}
.bc-war .wr-map img{position:absolute;inset:0;width:100%;height:100%;object-fit:fill}
.bc-war .wr-map-note{font-size:10px;color:#b6bbc6;margin-top:7px}
.bc-war .wr-marker{position:absolute;transform:translate(-50%,-50%);width:15px;height:15px;border-radius:50%;border:2px solid #ffb8c0;background:#c82239;box-shadow:0 0 9px #e52c4777;padding:0}
.bc-war .wr-map[data-ready=false] .wr-marker{display:none}
.bc-war .wr-map-empty{position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;color:#b6bbc6;font-size:12px}
.bc-war .wr-marker[aria-pressed=true]{background:#fff;border-color:#ef324c;box-shadow:0 0 0 5px #e92b4144}
.bc-war .wr-list{display:grid;gap:5px;margin-top:9px;max-height:285px;overflow:auto}
.bc-war .wr-list button{display:flex;align-items:center;text-align:left;gap:10px;background:#ffffff05;border:1px solid #ffffff0d;padding:9px;border-radius:6px;width:100%}
.bc-war .wr-list button[aria-pressed=true]{border-color:#ed354e;background:linear-gradient(90deg,#69152677,#1c1117)}
.bc-war .wr-list .wr-flag{font-size:23px;flex:none}
.bc-war .wr-list strong{font-size:12px;display:block}
.bc-war .wr-list small{display:block;color:#aeb1b8;font-size:10px;margin-top:3px}
.bc-war .wr-filter{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.bc-war .wr-filter select{background:#181b20;border:1px solid #ffffff25;border-radius:6px;padding:7px;font-size:12px;width:auto}
.bc-war .wr-cards{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(158px,calc((100% - 40px)/5));gap:9px;overflow:auto;scroll-snap-type:x proximity;padding:3px 0 5px}
.bc-war .wr-card{position:relative;isolation:isolate;min-height:150px;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;overflow:hidden;text-align:left;border:1px solid #ffffff25;border-radius:8px;background:#11161b;padding:10px;scroll-snap-align:start}
.bc-war .wr-card img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
.bc-war .wr-card:before{content:'';position:absolute;inset:0;background:linear-gradient(0deg,#080a0dfc 0%,#080a0dc0 30%,transparent 82%);z-index:-1}
.bc-war .wr-card[aria-pressed=true]{border-color:#e8354e;box-shadow:inset 0 0 0 1px #e8354e}
.bc-war .wr-card strong{font-size:13px;text-transform:uppercase}
.bc-war .wr-card small{font-size:11px;color:#c8c8cc;margin-top:4px}
.bc-war .wr-news{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:8px;margin-top:10px}
.bc-war .wr-news a{display:flex;flex-direction:column;gap:7px;border:1px solid #ffffff1b;border-radius:7px;background:#12151a;padding:12px;font-size:13px;line-height:1.4}
.bc-war .wr-news time,.bc-war .wr-muted{font-size:11px;color:#a7aab1}
.bc-war .wr-news a strong{font-weight:650}
.bc-war .wr-refresh{font-size:11px;color:#bfc0c6}
.bc-war .wr-details{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:9px;font-size:12px}
@container(max-width:850px){.bc-war .wr-top,.bc-war .wr-middle{grid-template-columns:1fr}.bc-war .wr-side{grid-template-columns:1fr 1fr}.bc-war .wr-hero{min-height:300px}.bc-war .wr-cards{grid-auto-columns:180px}}
@container(max-width:450px){.bc-war .wr-side{grid-template-columns:1fr}.bc-war .wr-hero{padding:14px;min-height:290px}.bc-war .wr-hero-image{width:100%;opacity:.65}.bc-war .wr-hero:after{background:linear-gradient(90deg,#08090bcf,#08090b33),linear-gradient(0deg,#08090bf0,transparent)}.bc-war .wr-cards{grid-auto-columns:165px}.bc-war .wr-disclaimer{display:none}}

/* Full-width panoramic hero: no stretching or object-fit cropping. */
.bc-war .wr-top{grid-template-columns:minmax(0,1fr);gap:10px}
.bc-war .wr-side{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.bc-war .wr-hero{aspect-ratio:3/1;min-height:0;padding:clamp(16px,1.8cqw,30px);justify-content:flex-end;background:#0a0b0d}
.bc-war .wr-hero-image{inset:0;width:100%;height:100%;object-fit:contain;object-position:center;opacity:1}
.bc-war .wr-hero[data-art=fallback] .wr-hero-image{width:68%;left:auto;object-position:right center}
.bc-war .wr-hero:after{background:linear-gradient(90deg,#08090bc9 0%,#08090b88 23%,#08090b12 40%,transparent 53%),linear-gradient(0deg,#08090b75,transparent 25%)}
.bc-war .wr-eyebrow{margin-bottom:auto}
.bc-war .wr-hero h1{max-width:37%;font-size:clamp(27px,3cqw,50px);line-height:1.02;text-wrap:balance}
.bc-war .wr-hero .wr-sub{max-width:37%;font-size:10px;letter-spacing:.08em}
.bc-war .wr-hero p{max-width:34%;font-size:clamp(11px,.94cqw,14px);line-height:1.45}
.bc-war .wr-hero .wr-actions{max-width:37%;gap:6px;margin-top:12px}
.bc-war .wr-hero .wr-actions .wr-action{padding:7px 10px}
.bc-war .wr-disclaimer{display:block;right:9px;bottom:7px;padding:3px 5px;background:#0008;border-radius:3px}
@container(max-width:1000px){
 .bc-war .wr-hero{aspect-ratio:auto;display:flex;padding:0 0 15px;overflow:hidden;gap:8px;min-height:0}
 .bc-war .wr-hero-image,.bc-war .wr-hero[data-art=fallback] .wr-hero-image{position:relative;inset:auto;width:100%;height:auto;aspect-ratio:3/1;object-fit:contain;object-position:center;background:#0a0b0d;z-index:0}
 .bc-war .wr-hero[data-art=fallback] .wr-hero-image{aspect-ratio:auto;max-height:300px}
 .bc-war .wr-hero:after{display:none}
 .bc-war .wr-hero .wr-eyebrow,.bc-war .wr-hero h1,.bc-war .wr-hero .wr-sub,.bc-war .wr-hero p,.bc-war .wr-hero .wr-actions{max-width:none;margin:0 15px}
 .bc-war .wr-hero h1{font-size:clamp(25px,4cqw,40px);text-wrap:wrap}
 .bc-war .wr-hero .wr-eyebrow{margin-top:4px}
 .bc-war .wr-disclaimer{position:static;margin:0 15px;background:transparent;padding:0}
}
@container(max-width:500px){.bc-war .wr-side{grid-template-columns:1fr}}


/* Atlas: rich, restrained geographic display, independent research provenance. */
.bc-war .wr-middle{grid-template-columns:minmax(0,2.6fr) minmax(220px,1fr);gap:12px}
.bc-war .wr-map{aspect-ratio:720/290;min-height:0;background:radial-gradient(ellipse at 50% 48%,#182c3e,#07111b 75%);border:1px solid #354655;box-shadow:inset 0 0 65px #0007}
.bc-war .wr-atlas-layer{position:absolute;inset:0;transform-origin:center;transition:transform .2s ease}
.bc-war .wr-map img{object-fit:fill;filter:brightness(1.08) saturate(.85)}
.bc-war .wr-map:after{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse,transparent 55%,#060b1238 100%)}
.bc-war .wr-map-toolbar{position:absolute;z-index:4;top:12px;left:12px;display:flex;flex-direction:column;gap:5px}
.bc-war .wr-map-toolbar button{width:35px;height:35px;background:#0c1724ed;border:1px solid #60718170;border-radius:7px;color:#eaf2ff;font-size:20px;line-height:1}
.bc-war .wr-marker{width:11px;height:11px;background:#d75a64;border:1.5px solid #ffd5da;box-shadow:0 0 0 5px #e64c5626,0 0 15px #e64c5660;z-index:2}
.bc-war .wr-marker[aria-pressed=true]{background:#ffedef;box-shadow:0 0 0 6px #e64c5655,0 0 17px #ef395a}
.bc-war .wr-map-key{position:absolute;z-index:3;bottom:10px;left:12px;display:flex;align-items:center;gap:8px;padding:7px 10px;background:#0a131ded;border:1px solid #53657555;border-radius:6px;font-size:10px;color:#bfcbd5}
.bc-war .wr-map-key:before{content:'';width:8px;height:8px;border-radius:50%;background:#d75a64;box-shadow:0 0 0 3px #d75a6430}
.bc-war .wr-source-state{font-size:10px;color:#b3bcc7;line-height:1.5;margin-top:5px}
.bc-war .wr-research-head{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center}
.bc-war .wr-research-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:12px 0}
.bc-war .wr-research-stat{background:linear-gradient(140deg,#202a36,#121921);border:1px solid #ffffff18;border-radius:8px;padding:13px}
.bc-war .wr-research-stat b{display:block;font-size:clamp(19px,2.3cqw,30px);font-weight:700;font-variant-numeric:tabular-nums}
.bc-war .wr-research-stat small{display:block;font-size:11px;color:#aeb9c6;margin-top:4px}
.bc-war .wr-country-table{max-height:280px;overflow:auto;border:1px solid #ffffff12;border-radius:8px;margin:8px 0}
.bc-war .wr-country-line{display:grid;grid-template-columns:1.2fr 1fr minmax(55px,.5fr);gap:8px;padding:9px 12px;border-bottom:1px solid #ffffff0d;font-size:12px;align-items:center}
.bc-war .wr-country-line span:last-child{text-align:right;font-variant-numeric:tabular-nums}
.bc-war .wr-country-line:first-child{background:#202832;position:sticky;top:0;color:#cbd5df;font-size:10px;text-transform:uppercase;font-weight:650}
.bc-war .wr-country-line span:nth-child(2){color:#acb7c4}
.bc-war .wr-data-links{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
@container(max-width:850px){.bc-war .wr-middle{grid-template-columns:1fr}}
@container(max-width:500px){.bc-war .wr-map{aspect-ratio:720/290;min-height:0}.bc-war .wr-research-stats{grid-template-columns:1fr 1fr}.bc-war .wr-country-line{font-size:11px;padding:8px}}
@media(prefers-reduced-motion:reduce){.bc-war .wr-atlas-layer{transition:none}}


/* Full-width cartographic atlas. Preserve the native equal-area projection. */
.bc-war .wr-middle{grid-template-columns:minmax(0,1fr);gap:12px}
.bc-war .wr-map{width:100%;aspect-ratio:1100/570;min-height:0;background:#07080b;border:0;border-radius:7px;box-shadow:none;margin-top:10px}
.bc-war .wr-map img{object-fit:contain;filter:none}
.bc-war .wr-map:after{display:none}
.bc-war .wr-map-toolbar{position:static;flex-direction:row;gap:5px;margin-left:auto}
.bc-war .wr-map-toolbar button{height:30px;width:32px;background:#12141b;border-color:#ffffff20}
.bc-war .wr-map-key{position:static;white-space:nowrap;background:transparent;border:0;padding:4px 0}
.bc-war .wr-atlas-footer{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:5px;padding:8px 2px 3px;border-top:1px solid #ffffff10}
.bc-war .wr-marker{width:12px;height:12px;background:#b83c4d;border:1.5px solid #ffbbc4;box-shadow:0 0 0 4px #ef40552b,0 0 13px #f5324966}
.bc-war .wr-marker[aria-pressed=true]{background:#ffd7dd;box-shadow:0 0 0 5px #f7354d44,0 0 15px #e43a56}
.bc-war .wr-list{grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));max-height:none}
@container(max-width:500px){.bc-war .wr-map{aspect-ratio:1100/570;min-height:0}.bc-war .wr-marker{width:9px;height:9px}.bc-war .wr-map-toolbar{margin-left:0}}

`;
export function createWarRoom(sh){
 const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
 const btn=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b};
 const link=(label,url,cls)=>{const a=el('a',label,cls);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a};
 const image=(file,cls)=>{const i=el('img',undefined,cls);i.alt='';i.loading='lazy';i.src=new URL(file,ART).href;i.onerror=()=>i.remove();return i};
 const css=el('style',style);sh.append(css);
 let selected=WATCH[0],region='All',query='',snapshot=null,root=null,host=null,timer=null,controller=null,disposed=false,refreshState='Awaiting source data',research=null,researchState='Awaiting first research sync',zoom=1;
 const matches=w=>(region==='All'||w.region===region)&&(!query||[w.title,w.region,w.type].join(' ').toLowerCase().includes(query));
 const select=w=>{selected=w;paint()};
 const countryNames={ukraine:/^Ukraine$/i,sudan:/^Sudan$/i,myanmar:/^Myanmar(?: \(Burma\))?$/i,drc:/^(?:DR Congo|Congo,? (?:Democratic Republic|DRC)|Democratic Republic of (?:the )?Congo|Congo \(Kinshasa\))$/i,haiti:/^Haiti$/i,yemen:/^Yemen$/i};
 const countryResearch=w=>{const pattern=countryNames[w.id];return research&&pattern?research.countries.filter(c=>pattern.test(c.country)):[]};
 function stop(){if(timer!==null)clearInterval(timer);timer=null;controller?.abort();controller=null;host=null;root=null}
 function paint(){
 if(!host?.isConnected||disposed)return;
 if(!root){root=el('section',undefined,'bc-war');host.replaceChildren(root)}else if(!root.isConnected)host.replaceChildren(root);
 const rows=WATCH.filter(matches),top=el('div',undefined,'wr-top'),hero=el('section',undefined,'wr-hero'),side=el('aside',undefined,'wr-side');
 const heroArt=image('hero-hd.webp','wr-hero-image');heroArt.alt='AI-generated illustration of Ukrainian and Russian soldiers facing each other';heroArt.loading='eager';heroArt.decoding='async';hero.dataset.art='hd';heroArt.onerror=()=>{hero.dataset.art='fallback';heroArt.onerror=()=>heroArt.remove();heroArt.src=new URL('hero.webp',ART).href};hero.append(heroArt,el('div','WAR ROOM // GLOBAL CONFLICT CENTER','wr-eyebrow'),el('h1','Russia – Ukraine war'),el('div','Full-scale invasion · conflict research','wr-sub'),el('p','Russia launched its full-scale invasion of Ukraine on 24 February 2022. Explore public conflict research and dated humanitarian reporting. No live battlefield positions are shown.'));
 const actions=el('div',undefined,'wr-actions');actions.append(btn('View theater',()=>{selected=WATCH[0];paint();root.querySelector('.wr-detail-panel')?.scrollIntoView({block:'nearest'})},'wr-action wr-primary'),btn('Conflict map',()=>root.querySelector('.wr-map')?.scrollIntoView({block:'center'}),'wr-action'),btn('Latest reports',()=>root.querySelector('.wr-report-panel')?.scrollIntoView({block:'start'}),'wr-action'),link('UCDP data',UCDP,'wr-action'));hero.append(actions);
 const overview=el('section',undefined,'wr-panel');overview.append(el('h3','Conflict overview'));const meta=el('div',undefined,'wr-meta');
 for(const [k,v] of [['Focus',selected.title],['Region',selected.region],['Type',selected.type],['Full-scale invasion',selected.id==='ukraine'?'24 Feb 2022':'—'],['Data',snapshot?.updatedAt?new Date(snapshot.updatedAt).toLocaleDateString():'Awaiting source sync']]){const row=el('div',undefined,'wr-meta-row');row.append(el('span',k),el('strong',v));meta.append(row)}overview.append(meta);
 const sources=el('section',undefined,'wr-panel');sources.append(el('h3','Data sources'),el('p','Banner: AI-generated illustration.','wr-muted'));
 for(const [short,title,desc,url] of [['UCDP','Uppsala Conflict Data Program',researchState,'https://ucdp.uu.se/downloads/'],['CFR','Council on Foreign Relations','Original editorial tracker · open for latest assessments','https://www.cfr.org/global-conflict-tracker/dashboard'],['UN','United Nations News',refreshState,UN]]){const a=link('',url,'wr-source'),copy=el('div');copy.append(el('strong',title),el('small',desc));a.append(el('b',short),copy);sources.append(a)}
 side.append(overview,sources);top.append(hero,side);
 const middle=el('div',undefined,'wr-middle'),mapPanel=el('section',undefined,'wr-panel'),mapHead=el('div',undefined,'wr-heading');mapHead.append(el('h2','BLACKCELL Global Conflict Atlas'),el('span','Equal Earth projection · Country overview','wr-muted'));mapPanel.append(mapHead);
 const map=el('div',undefined,'wr-map'),atlas=el('div',undefined,'wr-atlas-layer'),mapImg=image('world-equal-earth.svg');mapImg.alt='Equal Earth world atlas with generalized Natural Earth country borders';atlas.append(mapImg);map.append(atlas);atlas.style.transform='scale('+zoom+')';const tools=el('div',undefined,'wr-map-toolbar');for(const [label,title,change] of [['+','Zoom in',()=>Math.min(2.2,zoom+.25)],['−','Zoom out',()=>Math.max(1,zoom-.25)],['⤢','Reset zoom',()=>1]]){const b=btn(label,()=>{zoom=change();atlas.style.transform='scale('+zoom+')'});b.setAttribute('aria-label',title);tools.append(b)}mapHead.append(tools);map.dataset.ready='false';mapImg.onload=()=>map.dataset.ready='true';mapImg.onerror=()=>{mapImg.remove();map.append(el('p','Map artwork awaiting installation. Use the conflict list below or the linked source tracker.','wr-map-empty'))};
 for(const w of rows){const b=btn('',()=>select(w),'wr-marker');b.style.left=w.x+'%';b.style.top=w.y+'%';const matched=countryResearch(w);b.title=w.title+(matched.length&&research?' · UCDP '+research.period+' candidate events: '+matched.reduce((n,c)=>n+c.events,0).toLocaleString():'');b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(w===selected));atlas.append(b)}
 const atlasFooter=el('div',undefined,'wr-atlas-footer');atlasFooter.append(el('span','Country watchlist','wr-map-key'),el('span','Equal Earth · Natural Earth 1:110m · Generalized boundaries, not territorial control','wr-muted'));mapPanel.append(map,atlasFooter,el('p','Markers refer to broad country or regional locations. They do not indicate live incidents, front lines or troop movements.','wr-map-note'));
 const listPanel=el('section',undefined,'wr-panel');const listHead=el('div',undefined,'wr-heading');listHead.append(el('h3','Conflict watchlist'),link('CFR tracker ↗',CFR,'wr-muted'));const list=el('div',undefined,'wr-list');for(const w of rows){const b=btn('',()=>select(w)),copy=el('span');copy.append(el('strong',w.title),el('small',w.region+' · '+w.type));b.append(el('span',w.flag,'wr-flag'),copy);b.setAttribute('aria-pressed',String(w===selected));list.append(b)}if(!rows.length)list.append(el('p','No matching conflicts.','wr-muted'));listPanel.append(listHead,list);middle.append(mapPanel,listPanel);
 const theaters=el('section'),th=el('div',undefined,'wr-heading'),filters=el('div',undefined,'wr-filter');th.append(el('h2','Conflict watchlist'));const regionSelect=el('select');regionSelect.setAttribute('aria-label','Filter conflict region');for(const r of ['All',...new Set(WATCH.map(w=>w.region))]){const o=el('option',r==='All'?'All regions':r);o.value=r;regionSelect.append(o)}regionSelect.value=region;regionSelect.onchange=()=>{region=regionSelect.value;paint()};filters.append(regionSelect);th.append(filters);theaters.append(th);const cards=el('div',undefined,'wr-cards');for(const w of rows){const b=btn('',()=>select(w),'wr-card');if(['ukraine','israel-palestine','sudan','myanmar','drc'].includes(w.id))b.append(image(w.id+'.webp'));b.append(el('strong',w.title),el('small',w.type+' · '+w.region));b.setAttribute('aria-pressed',String(w===selected));cards.append(b)}theaters.append(cards);
 const detail=el('section',undefined,'wr-panel wr-detail-panel');detail.append(el('h3',selected.title));const dt=el('div',undefined,'wr-details');dt.append(el('span',selected.region+' · '+selected.type),link('Conflict tracker ↗',CFR,'wr-action'),link('Research datasets ↗',UCDP,'wr-action'));detail.append(dt);const selectedResearch=countryResearch(selected);if(selectedResearch.length)detail.append(el('p','UCDP '+research.period+' · '+selectedResearch.map(c=>c.country+': '+c.events.toLocaleString()+' coded candidate events').join(' · ')+' · monthly research, not live incidents.','wr-source-state'));
 const researchPanel=el('section',undefined,'wr-panel'),researchHead=el('div',undefined,'wr-research-head');researchHead.append(el('h2','UCDP research data'),link('Official dataset ↗','https://ucdp.uu.se/downloads/','wr-action'));researchPanel.append(researchHead,el('p',researchState,'wr-source-state'));
 if(research){const stats=el('div',undefined,'wr-research-stats');for(const [label,value] of [['Release month',research.period],['Countries in release',research.countryCount],['Coded events in release',research.eventCount]]){const cell=el('div',undefined,'wr-research-stat');cell.append(el('b',typeof value==='number'?value.toLocaleString():value),el('small',label));stats.append(cell)}researchPanel.append(stats);
 const table=el('div',undefined,'wr-country-table');const row=values=>{const line=el('div',undefined,'wr-country-line');for(const v of values)line.append(el('span',String(v)));return line};table.append(row(['Country','Region','Events']));for(const c of research.countries.filter(c=>!query||[c.country,c.region].join(' ').toLowerCase().includes(query)))table.append(row([c.country,c.region,c.events.toLocaleString()]));researchPanel.append(table);
 researchPanel.append(el('p','Monthly candidate records are preliminary, not real-time incident counts. Source: Uppsala Conflict Data Program (UCDP), Candidate Events Dataset '+research.version+'; Hegre et al. (2020), Research & Politics.','wr-source-state'))}
 else researchPanel.append(el('p','The automatic release importer has not supplied a verified dataset yet. No research totals are fabricated.','wr-source-state'));
 const dataLinks=el('div',undefined,'wr-data-links');dataLinks.append(link('CFR interactive dashboard ↗','https://www.cfr.org/global-conflict-tracker/dashboard','wr-action'),link('CFR conflict map ↗',CFR,'wr-action'),link('UCDP conflict encyclopedia ↗',UCDP,'wr-action'),link('UCDP charts & maps ↗','https://ucdp.uu.se/downloads/charts/','wr-action'));researchPanel.append(dataLinks);
 const reports=el('section',undefined,'wr-panel wr-report-panel'),rh=el('div',undefined,'wr-heading');rh.append(el('h2','Latest developments'),btn('Refresh reports',()=>void refresh(),'wr-action'));reports.append(rh,el('p',refreshState,'wr-refresh'));
 const news=el('div',undefined,'wr-news');const items=(snapshot?.reports||[]).filter(x=>selected.terms.test(x.title)).slice(0,8);
 for(const item of items){const a=link('',item.url);a.append(el('strong',item.title),el('time','UN News · '+new Date(item.published).toLocaleString()));news.append(a)}
 if(!items.length)news.append(el('p','No matching reports in the latest downloaded feed. See the original sources for further coverage.','wr-muted'));reports.append(news);
 root.replaceChildren(top,middle,theaters,detail,researchPanel,reports);
 }
 async function loadSnapshot(name,signal,valid){
 // Fetch only the explicitly public conflict snapshots. No user data or credentials.
 const urls=["https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/main/assets/war-room/"+name,new URL('./assets/war-room/'+name,import.meta.url).href];
 let last;
 for(const url of urls){try{const response=await fetch(url,{cache:'no-store',signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!response.ok)throw Error('HTTP '+response.status);const value=await response.json();if(!valid(value))throw Error('Source snapshot pending');return value}catch(error){last=error;if(signal.aborted)break}}
 throw last||Error('No snapshot');
 }
 async function refresh(){if(disposed||!host?.isConnected||controller)return;const ac=new AbortController();controller=ac;const timeout=setTimeout(()=>ac.abort(),12000);
 try{const d=await loadSnapshot('feed.json',ac.signal,d=>Number.isFinite(Date.parse(d?.updatedAt))&&Array.isArray(d.reports));snapshot={updatedAt:d.updatedAt,reports:d.reports.filter(x=>{try{return typeof x.title==='string'&&Number.isFinite(Date.parse(x.published))&&new URL(x.url).protocol==='https:'&&new URL(x.url).hostname==='news.un.org'}catch{return false}}).slice(0,100)};const stale=Date.now()-Date.parse(snapshot.updatedAt)>7200000;refreshState=(stale?'Last successful sync (stale): ':'Last successful sync: ')+new Date(snapshot.updatedAt).toLocaleString()+' · UN News';}
 catch{refreshState=snapshot?'Refresh unavailable · showing last downloaded reports from '+new Date(snapshot.updatedAt).toLocaleString():'Source sync not available yet · open UN News for current reporting.'}
 finally{clearTimeout(timeout);if(controller===ac)controller=null;if(host?.isConnected&&!disposed)paint()}
 if(disposed||!host?.isConnected)return;try{const x=await loadSnapshot('research.json',AbortSignal.timeout(12000),x=>/^\d{2}\.0\.\d{1,2}$/.test(x?.version||'')&&/^\d{4}-\d{2}$/.test(x.period||'')&&Number.isFinite(Date.parse(x.checkedAt))&&Array.isArray(x.countries)&&Number.isSafeInteger(x.countryCount)&&Number.isSafeInteger(x.eventCount));research={...x,countries:x.countries.filter(c=>typeof c.country==='string'&&typeof c.region==='string'&&Number.isSafeInteger(c.events)&&c.events>=0)};researchState='Release '+x.version+' · '+x.period+' · '+(Date.now()-Date.parse(x.checkedAt)>172800000?'Stale check: ':'Checked: ')+new Date(x.checkedAt).toLocaleString();}catch{researchState=research?'Research refresh unavailable · showing release '+research.version+' ('+research.period+')':'Awaiting first successful UCDP release sync';}if(host?.isConnected&&!disposed)paint();
 }
 return {render(d,q){host=d;query=String(q||'').toLowerCase();paint();if(timer===null){void refresh();timer=setInterval(()=>void refresh(),300000)}},stop,dispose(){disposed=true;stop();css.remove()}};
}
