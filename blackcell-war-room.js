/* BLACKCELL War Room — public conflict research, no operational tracking. */
const ART=new URL('./assets/war-room/',import.meta.url);
const CFR='https://www.cfr.org/global-conflict-tracker', UCDP='https://ucdp.uu.se/', UN='https://news.un.org/en/';
const WATCH=[
 {id:'ukraine',title:'Russia – Ukraine war',region:'Europe & Eurasia',type:'Interstate war',flag:'🇺🇦',x:56.847,y:18.573,terms:/ukrain|\bkyiv\b/i},
 {id:'israel-palestine',title:'Israeli–Palestinian conflict',region:'Middle East',type:'Armed conflict',flag:'🌐',x:58.605,y:28.91,terms:/\bgaza\b|palestin|west bank|east jerusalem/i},
 {id:'sudan',title:'Sudan civil war',region:'Africa',type:'Civil war',flag:'🇸🇩',x:57.81,y:39.741,terms:/^(?!.*south sudan).*\bsudan(?:ese)?\b/i},
 {id:'myanmar',title:'Myanmar conflict',region:'Asia',type:'Civil war',flag:'🇲🇲',x:74.596,y:35.721,terms:/myanmar|burma/i},
 {id:'drc',title:'DR Congo conflict',region:'Africa',type:'Armed conflict',flag:'🇨🇩',x:56.083,y:52.064,terms:/congo|drc/i},
 {id:'armenia',title:'Armenia–Azerbaijan tensions',region:'Europe & Eurasia',type:'Territorial dispute',flag:'🌐',x:60.564,y:23.692,terms:/armenia|azerbaijan/i},
 {id:'haiti',title:'Violence in Haiti',region:'Americas',type:'Criminal violence',flag:'🇭🇹',x:31.186,y:37.053,terms:/haiti/i},
 {id:'yemen',title:'Conflict in Yemen and the Red Sea',region:'Middle East',type:'Armed conflict',flag:'🇾🇪',x:62.496,y:39.741,terms:/yemen|red sea/i}
];

const THEATERS={
 ukraine:{start:'2022-02-24',startLabel:'Full-scale invasion',summary:'Russia’s full-scale invasion of Ukraine began on 24 February 2022. Explore the historical record, humanitarian developments and public research.',art:'hero-hd.webp',actors:[['Ukraine','UA'],['Russia','RU']],cfr:'conflict-ukraine',names:['Ukraine','Russia','Russia (Soviet Union)']},
 'israel-palestine':{start:'2023-10-07',startLabel:'October 2023 war phase',summary:'A longstanding conflict over sovereignty, territory, security and Palestinian self-determination. This counter refers to the war phase that began in October 2023, not the entire historical conflict.',art:'israel-palestine-banner.webp?v=20261214-hd1',cardArt:'israel-palestine-card.webp?v=20261214-hd1',fallbackArt:'israel-palestine.webp',actors:[['Israel','IL'],['Palestinian territories','PS'],['Hamas',null],['Palestinian Authority',null]],cfr:'israeli-palestinian-conflict',names:['Israel','Palestine','Palestinian territories']},
 sudan:{start:'2023-04-15',startLabel:'Current civil war began',summary:'Sudan’s current civil war began in April 2023 between the Sudanese Armed Forces and Rapid Support Forces, with widespread humanitarian consequences.',art:'sudan-banner.webp?v=20261214-hd1',cardArt:'sudan-card.webp?v=20261214-hd1',fallbackArt:'sudan.webp',actors:[['Sudanese Armed Forces','SD'],['Rapid Support Forces',null]],cfr:'power-struggle-sudan',names:['Sudan']},
 myanmar:{start:'2021-02-01',startLabel:'Military coup / current phase',summary:'Myanmar’s 2021 military coup intensified longstanding internal armed conflicts involving the military, resistance groups and ethnic armed organizations.',art:'myanmar.webp',actors:[['Myanmar military','MM'],['Resistance and ethnic armed organizations',null]],cfr:'rohingya-crisis-myanmar',names:['Myanmar','Myanmar (Burma)']},
 drc:{summary:'The Democratic Republic of Congo has experienced overlapping armed conflicts, political instability and displacement over decades. No single start date represents every conflict.',art:'drc-banner.webp?v=20261214-hd1',cardArt:'drc-card.webp?v=20261214-hd1',fallbackArt:'drc.webp',actors:[['DR Congo','CD'],['Rwanda','RW'],['M23',null]],names:['DR Congo','DR Congo (Zaire)','Congo, Democratic Republic of','Democratic Republic of the Congo','Congo (Kinshasa)']},
 armenia:{summary:'Armenia and Azerbaijan have a longstanding territorial dispute and a changing diplomatic relationship. No single current-war duration is assigned.',actors:[['Armenia','AM'],['Azerbaijan','AZ']],names:['Armenia','Azerbaijan']},
 haiti:{summary:'Haiti faces armed criminal violence, political instability and a humanitarian crisis. This is not classified as a conventional interstate war.',actors:[['Haiti','HT'],['Armed criminal groups',null]],names:['Haiti']},
 yemen:{summary:'Yemen’s civil war and related regional conflict involve multiple actors and phases. A single continuous active-war duration would be misleading.',art:'yemen-banner.webp?v=20261214-hd1',cardArt:'yemen-card.webp?v=20261214-hd1',actors:[['Yemen','YE'],['Ansar Allah (Houthis)',null],['Saudi Arabia','SA']],cfr:'war-yemen',names:['Yemen','Yemen (North Yemen)','Yemen (South Yemen)']}
};
const cfrDashboard='https://www.cfr.org/global-conflict-tracker/dashboard';
function relativeTime(value){const t=Date.parse(value);if(!Number.isFinite(t))return 'Not synchronized';const m=Math.max(0,Math.floor((Date.now()-t)/60000));return m<1?'Just now':m<60?m+'m ago':m<1440?Math.floor(m/60)+'h ago':Math.floor(m/1440)+'d ago'}
function durationLabel(date){if(!date)return 'Multiple conflict phases';const now=new Date(),day=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()),start=Date.parse(date+'T00:00:00Z');return 'DAY '+Math.max(1,1+Math.floor((day-start)/86400000)).toLocaleString()}
const style=`
.shell:is([data-view=warroom],[data-view=conflictmonitor])>.main>.hero,.shell:is([data-view=warroom],[data-view=conflictmonitor]) .dominion-section-intro,.shell:is([data-view=warroom],[data-view=conflictmonitor]) #countriesPanel,.shell:is([data-view=warroom],[data-view=conflictmonitor]) #tabs,.shell:is([data-view=warroom],[data-view=conflictmonitor]) #cards,.shell:is([data-view=warroom],[data-view=conflictmonitor]) .country-banner,.shell:is([data-view=warroom],[data-view=conflictmonitor]) #directoryTabs,.shell:is([data-view=warroom],[data-view=conflictmonitor])>.main>p.notice{display:none!important}
.shell:is([data-view=warroom],[data-view=conflictmonitor]) .workspace{display:block;margin:0;padding:0 14px 24px;min-width:0}
.shell:is([data-view=warroom],[data-view=conflictmonitor]) .workspace>.panel{border:0;background:none;padding:0;box-shadow:none;min-width:0}
.shell:is([data-view=warroom],[data-view=conflictmonitor]) #directory{display:block;padding:0}
@media(min-width:1000px){.shell:is([data-view=warroom],[data-view=conflictmonitor])[data-experience=owner]:not(.ud-is-watching){grid-template-columns:15.5% minmax(0,1fr)}}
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


/* Theater command controller */
.bc-war .wr-hero-image{animation:wr-reveal .65s ease-out both;will-change:transform,opacity}
.bc-war .wr-hero[data-art=hd] .wr-hero-image{transform:scale(1.01);transition:transform .55s ease-out}
.bc-war .wr-hero[data-art=card] .wr-hero-image{object-fit:contain;object-position:right center;width:64%;opacity:.82}
.bc-war .wr-hero[data-art=none]{background:radial-gradient(ellipse at 80% 25%,#344052,#10151e 50%,#08090b)}
.bc-war .wr-hero[data-art=card] .wr-hero-image,.bc-war .wr-hero[data-art=none] .wr-hero-image{animation:wr-reveal .55s ease-out both}
.bc-war .wr-hero[data-art=hd] .wr-hero-image{animation:wr-reveal .65s ease-out both}
@keyframes wr-reveal{from{opacity:0}to{opacity:1}}
.bc-war .wr-duration{font-weight:750;color:#ecbac1;letter-spacing:.045em}
.bc-war .wr-live{display:inline-flex;gap:7px;align-items:center;font-size:10px;font-weight:700;letter-spacing:.06em}
.bc-war .wr-live:before{content:'';width:7px;height:7px;border-radius:50%;background:#d39b54;box-shadow:0 0 0 3px #d39b5420}
.bc-war .wr-live[data-state=fresh]:before{background:#56d3a0;box-shadow:0 0 0 3px #56d3a020;animation:wr-pulse 2.6s ease-in-out infinite}
@keyframes wr-pulse{50%{box-shadow:0 0 0 6px #56d3a00c}}
.bc-war .wr-actors{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.bc-war .wr-actors button,.bc-war .wr-actor{border:1px solid #ffffff22;background:#171c24;color:#d6dce6;padding:6px 9px;border-radius:16px;font-size:11px}
.bc-war .wr-actors button:hover{border-color:#cc5264}
.bc-war button.wr-source{width:100%;text-align:left;background:#ffffff04;cursor:pointer}
.bc-war .wr-source .wr-source-copy{flex:1;min-width:0}
.bc-war .wr-source-arrow{font-size:16px;color:#abb4c2}
.bc-war .wr-source-status{display:flex;justify-content:space-between;gap:6px;align-items:center;margin:8px 0 0;font-size:11px;color:#aeb9c5}
.bc-war .wr-detail-panel{scroll-margin-top:12px}
.bc-war .wr-map-panel{scroll-margin-top:12px}
.bc-war .wr-command-dialog{width:min(880px,calc(100% - 24px));max-width:none;max-height:90vh;overflow:auto;padding:18px;background:#0c1016;color:#f0f3f8;border:1px solid #414958;border-radius:14px;box-shadow:0 20px 80px #000c}
.bc-war .wr-command-dialog::backdrop{background:#000a;backdrop-filter:blur(5px)}
.bc-war .wr-command-dialog[data-kind=atlas]{width:min(1400px,calc(100% - 20px))}
.bc-war .wr-command-dialog .wr-map{margin-top:16px}
.bc-war .wr-command-dialog .wr-report-panel,.bc-war .wr-command-dialog .wr-panel{margin-top:12px}
.bc-war .wr-dialog-head{display:flex;justify-content:space-between;align-items:center;gap:10px;padding-bottom:12px;border-bottom:1px solid #ffffff20}
.bc-war .wr-dialog-head button{background:#242932;border:1px solid #ffffff20;border-radius:7px;padding:7px 10px}
.bc-war .wr-dialog-body{display:grid;gap:10px;margin-top:12px}
.bc-war .wr-freshness{font-size:11px;color:#aeb9c5;line-height:1.5}
@media(prefers-reduced-motion:reduce){.bc-war .wr-hero-image,.bc-war .wr-live:before{animation:none!important;transition:none!important;transform:none!important}}


.bc-war .wr-history-table .wr-country-line{grid-template-columns:minmax(92px,1.2fr) 54px repeat(4,minmax(65px,1fr));min-width:520px}
.bc-war .wr-history-table .wr-country-line span:nth-child(n+3){text-align:right;font-variant-numeric:tabular-nums}
.bc-war .wr-hero[data-changed=false] .wr-hero-image{animation:none}
.bc-war .wr-hero[data-art=hd] .wr-hero-image{transform:translate(var(--wr-dx,0%),var(--wr-dy,0%)) scale(1.01);animation:wr-drift 28s ease-in-out infinite alternate}
.bc-war .wr-hero[data-art=hd][data-changed=true] .wr-hero-image{animation:wr-reveal .65s ease-out both,wr-drift 28s ease-in-out infinite alternate}
@keyframes wr-drift{from{transform:translate(var(--wr-dx,0%),var(--wr-dy,0%)) scale(1.01)}to{transform:translate(var(--wr-dx,0%),var(--wr-dy,0%)) scale(1.03)}}
@media(prefers-reduced-motion:reduce){.bc-war .wr-hero[data-art=hd] .wr-hero-image{animation:none!important;transform:none!important}}


.bc-war .wr-hero .wr-outgoing{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:-1;pointer-events:none;animation:wr-out .65s ease-out both!important;transform:none!important}
@keyframes wr-out{from{opacity:1}to{opacity:0}}
.bc-war .wr-hero[data-art=card] .wr-hero-image:not(.wr-outgoing){object-position:right center}
@container(max-width:1000px){.bc-war .wr-hero[data-art=card] .wr-hero-image:not(.wr-outgoing){width:100%;height:auto;object-fit:contain;aspect-ratio:3/1;object-position:center}.bc-war .wr-hero .wr-outgoing{display:none}}


/* Dedicated theater workspace, not an atlas scroll shortcut. */
.bc-war .wr-command-dialog[data-kind=theater]{width:min(1300px,calc(100% - 24px));max-height:92vh;overscroll-behavior:contain}
.bc-war .wr-command-dialog[data-kind=theater] .wr-dialog-head{position:sticky;top:-18px;background:#0c1016;z-index:4;padding-top:10px}
.bc-war .wr-theater-intro{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:16px;align-items:center;border-bottom:1px solid #ffffff15;padding:10px 0 15px}
.bc-war .wr-theater-intro h2{font-size:clamp(20px,3cqw,34px);margin:5px 0 8px}
.bc-war .wr-theater-intro p{font-size:13px;line-height:1.55;margin:6px 0}
.bc-war .wr-theater-art{width:100%;height:auto;max-height:180px;object-fit:contain;border-radius:8px}
.bc-war .wr-theater-grid{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(245px,1fr);gap:12px;align-items:start}
.bc-war .wr-theater-grid .wr-panel{margin:0}
.bc-war .wr-theater-grid .wr-map{aspect-ratio:1100/570;min-height:0}
.bc-war .wr-command-dialog[data-kind=theater] .wr-actions{margin-top:12px}
@media(max-width:850px){.bc-war .wr-theater-grid,.bc-war .wr-theater-intro{grid-template-columns:1fr}}


/* Authenticated in-app pages: /intel and /theater/:id. No nested theater modal. */
.shell:is([data-view=warroom],[data-view=conflictmonitor])[data-war-page=theater]{grid-template-columns:minmax(0,1fr)!important}
.shell:is([data-view=warroom],[data-view=conflictmonitor])[data-war-page=theater]>.sidebar{display:none!important}
.shell:is([data-view=warroom],[data-view=conflictmonitor])[data-war-page=theater]>.main{width:100%;max-width:none;padding-inline:clamp(8px,1.2cqw,20px)!important}
.shell:is([data-view=warroom],[data-view=conflictmonitor])[data-war-page=theater]>.main>.topbar{display:none!important}
.shell:is([data-view=warroom],[data-view=conflictmonitor])[data-war-page=theater] .workspace{padding:0 0 20px}
.bc-war[data-page=theater]{gap:10px;container-type:inline-size}
.bc-war .wr-command-nav{position:sticky;top:0;z-index:6;display:flex;align-items:center;gap:9px;flex-wrap:wrap;background:#0d1017f5;backdrop-filter:blur(14px);border:1px solid #ffffff25;border-radius:9px;padding:9px 12px}
.bc-war .wr-command-nav select{max-width:min(100%,300px);background:#34151e;border:1px solid #8f3346;border-radius:6px;padding:9px 12px;font-size:12px;color:#ffd6db}
.bc-war .wr-command-path,.bc-war .wr-command-clock{font-family:ui-monospace,monospace;font-size:10px;color:#bfc5d1;letter-spacing:.06em}
.bc-war .wr-command-clock{margin-left:auto;font-variant-numeric:tabular-nums;color:#e5e9f2}
.bc-war .wr-theater-content{display:grid;grid-template-columns:minmax(0,1fr) minmax(235px,28%);align-items:start;gap:10px;scroll-margin-top:60px}
.bc-war .wr-theater-main,.bc-war .wr-theater-rail{display:grid;gap:10px;min-width:0;align-content:start}
.bc-war .wr-theater-main .wr-hero{aspect-ratio:3/1;min-height:260px}
.bc-war .wr-theater-main .wr-hero h1{max-width:48%;font-size:clamp(26px,3.7cqw,48px)}
.bc-war .wr-theater-main .wr-hero p,.bc-war .wr-theater-main .wr-hero .wr-sub,.bc-war .wr-theater-main .wr-hero .wr-actions{max-width:48%}
.bc-war .wr-theater-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:stretch}
.bc-war .wr-theater-facts>section:last-child{grid-column:1/-1}
.bc-war .wr-theater-rail .wr-news{display:grid;grid-template-columns:1fr;max-height:650px;overflow:auto}
.bc-war .wr-theater-rail .wr-news a{display:grid;gap:7px;padding:12px;border:1px solid #ffffff1e;background:#141923;border-radius:7px}
.bc-war .wr-matrix-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:8px;margin-top:10px}
.bc-war .wr-matrix-card{display:flex;flex-direction:column;gap:8px;padding:12px;background:#171b24;border:1px solid #ffffff18;border-radius:7px}
.bc-war .wr-matrix-card .wr-action{margin-top:auto;font-size:11px}
.bc-war .wr-matrix-code{font-family:ui-monospace,monospace;font-size:11px;color:#d85c70}
.bc-war .wr-global-command{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:16px;background:linear-gradient(120deg,#171b23,#0a0c10);border:1px solid #ffffff20;border-radius:10px}
.bc-war .wr-global-command h1{font-size:clamp(25px,3cqw,40px);margin:5px 0}
.bc-war .wr-global-actions{display:flex;gap:6px;flex-wrap:wrap}
.bc-war[data-page=global]{container-type:inline-size}
.bc-war .wr-featured{width:100%;text-align:left;min-width:0}
.bc-war .wr-featured-title{font-size:clamp(24px,3cqw,50px);font-weight:850;line-height:1.05;letter-spacing:-.035em;text-transform:uppercase;text-shadow:0 2px 10px #000;max-width:35%}
.bc-war .wr-featured:focus-visible{outline:2px solid #fff;outline-offset:3px}
.bc-war .wr-featured .wr-primary:hover{filter:brightness(1.18)}
.bc-war .wr-featured .wr-hero-image{animation:none!important;transform:none!important}
.bc-war[data-page=theater]>.wr-hero[data-art=hd] .wr-hero-image{animation:none!important;transform:none!important}
@container(max-width:1000px){.bc-war .wr-featured-title{max-width:none;margin:0 15px}.bc-war .wr-featured .wr-sub{margin:0 15px}}
.bc-war .wr-card .wr-card-open{color:#f2b4bd;font-size:9px;letter-spacing:.07em}
@container(max-width:950px){.bc-war .wr-theater-content{grid-template-columns:1fr}.bc-war .wr-theater-rail{grid-template-columns:1fr 1fr}.bc-war .wr-theater-main .wr-hero{min-height:0}}
@container(max-width:650px){.bc-war .wr-theater-facts,.bc-war .wr-theater-rail{grid-template-columns:1fr}.bc-war .wr-command-path{display:none}.bc-war .wr-command-clock{margin-left:0}.bc-war .wr-theater-main .wr-hero{aspect-ratio:auto;min-height:0}.bc-war .wr-theater-main .wr-hero h1,.bc-war .wr-theater-main .wr-hero p,.bc-war .wr-theater-main .wr-hero .wr-sub,.bc-war .wr-theater-main .wr-hero .wr-actions{max-width:100%}}

.bc-war .wr-fatality-panel{display:grid;gap:10px}
.bc-war .wr-fatality-countries{display:grid;gap:12px}
.bc-war .wr-fatality-country{display:grid;gap:10px;padding:12px;background:#101013;border:1px solid #ffffff25;border-radius:10px}
.bc-war .wr-fatality-country-heading{display:flex;align-items:center;gap:9px}
.bc-war .wr-fatality-country-heading:before{display:none}
.bc-war .wr-fatality-flag{font-size:25px}
.bc-war[data-page=global] .wr-fatality-panel{display:none!important}
.bc-war .wr-fatality-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:9px}
.bc-war .wr-fatality-card{background:#141417;border:1px solid #ffffff1e;border-radius:8px;padding:12px;display:grid;gap:8px;align-content:start}
.bc-war .wr-fatality-number{display:block;font-size:clamp(17px,2.2cqw,32px);font-variant-numeric:tabular-nums;line-height:1.2}
.bc-war .wr-fatality-entry{display:grid;gap:7px;font-size:12px;border-top:1px solid #ffffff15;padding-top:8px}
.bc-war .wr-fatality-entry a{justify-self:start}
`;
const FATALITY_COUNTRIES={UA:'Ukraine',RU:'Russia',IL:'Israel',PS:'Palestinian territories',SD:'Sudan',MM:'Myanmar',CD:'DR Congo',RW:'Rwanda',AM:'Armenia',AZ:'Azerbaijan',HT:'Haiti',YE:'Yemen',SA:'Saudi Arabia'};
const countryLabel=code=>FATALITY_COUNTRIES[code]||code;
const countryFlag=code=>String.fromCodePoint(...[...code].map(ch=>127397+ch.charCodeAt(0)));
export function fatalityCountries(theaterId,records=[]){
 const known=(THEATERS[theaterId]?.actors||[]).map(actor=>actor[1]).filter(Boolean);
 return [...new Set([...known,...records.filter(r=>r.theater===theaterId&&r.sex==='men'&&validFatalityRecord(r)).map(r=>r.countryCode)])];
}
export function validFatalityRecord(row){
 if(!row||!WATCH.some(w=>w.id===row.theater)||!['military','civilian'].includes(row.group)||!['men','all'].includes(row.sex)||!Number.isSafeInteger(row.count)||row.count<0||!['verified minimum','confirmed','estimate','official claim'].includes(row.status))return false;
 if(!Object.hasOwn(FATALITY_COUNTRIES,row.countryCode)||!['location','nationality','military affiliation'].includes(row.countryBasis))return false;
 if(!['population','source','note'].every(k=>typeof row[k]==='string'&&row[k].trim()&&row[k].length<=1000))return false;
 const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!validDay(row.from)||!validDay(row.through)||row.from>row.through||row.through>new Date().toISOString().slice(0,10))return false;
 try{const url=new URL(row.url);return url.protocol==='https:'&&!url.username&&!url.password}catch{return false}
}
export function createWarRoom(sh,options={}){
 const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
 const btn=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b};
 const link=(label,url,cls)=>{const a=el('a',label,cls);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a};
 const image=(file,cls)=>{const i=el('img',undefined,cls);i.alt='';i.loading='lazy';i.src=new URL(file,ART).href;i.onerror=()=>i.remove();return i};
 const heroIsHD=w=>['ukraine','israel-palestine','sudan','drc','yemen'].includes(w.id);
 const artFallback=(img,fallback,onMissing)=>()=>{if(fallback){const previous=fallback;fallback=null;img.src=new URL(previous,ART).href}else onMissing()};
 const css=el('style',style);sh.append(css);
 let fatalityData=null,fatalityFailed=false,casualtyRegistry=null;
 let scope='armed',category='All',selected=WATCH[0],region='All',query='',snapshot=null,root=null,host=null,timer=null,controller=null,disposed=false,refreshState='Awaiting source data',research=null,researchState='Awaiting first research sync',zoom=1,cfrData=null,history=null,historyFailed=false,cfrFailed=false,newsFailed=false,researchFailed=false,drawerKind=null,previousFocus=null,heroId=null,requestEpoch=0,pageMode='global',globalScroll=0,clockTimer=null;
 const armedTypes=new Set(['Interstate war','Armed conflict']);
 const monitorTypes=new Set(['Civil war','Territorial dispute','Criminal violence']);
 const scopedWatch=()=>WATCH.filter(w=>(scope==='armed'?armedTypes:monitorTypes).has(w.type));
 const selections={armed:WATCH[0],monitor:WATCH.find(w=>monitorTypes.has(w.type))};
 const matches=w=>(category==='All'||w.type===category)&&(region==='All'||w.region===region)&&(!query||[w.title,w.region,w.type].join(' ').toLowerCase().includes(query));
 const shell=()=>sh.querySelector('.shell');
 const scrollHost=()=>shell();
 const openTheater=w=>{if(pageMode==='global')globalScroll=scrollHost()?.scrollTop||0;selected=w;selections[scope]=w;pageMode='theater';drawerKind=null;zoom=1.5;paint();if(scrollHost())scrollHost().scrollTop=0};
 const backToGlobal=()=>{pageMode='global';drawerKind=null;zoom=1;paint();if(scrollHost())scrollHost().scrollTop=globalScroll};
 const select=w=>{if(pageMode!=='global')return;const scroll=scrollHost(),position=scroll?.scrollTop||0,oldCards=root?.querySelector('.wr-cards'),cardPosition=oldCards?.scrollLeft||0;selected=w;selections[scope]=w;drawerKind=null;paint();const newCards=root?.querySelector('.wr-cards');if(newCards)newCards.scrollLeft=cardPosition;root?.querySelector('.wr-card[aria-pressed=true]')?.focus({preventScroll:true});if(scroll)scroll.scrollTop=position};
 const routeName=w=>w.id==='ukraine'?'russia-ukraine':w.id;
 const tickClock=()=>{const n=root?.querySelector('[data-war-clock]');if(n)n.textContent=new Date().toISOString().slice(11,19)+' UTC'};
 const countryNames={ukraine:/^Ukraine$/i,sudan:/^Sudan$/i,myanmar:/^Myanmar(?: \(Burma\))?$/i,drc:/^(?:DR Congo|Congo,? (?:Democratic Republic|DRC)|Democratic Republic of (?:the )?Congo|Congo \(Kinshasa\))$/i,haiti:/^Haiti$/i,yemen:/^Yemen$/i};
 const countryResearch=w=>{const names=THEATERS[w.id]?.names||[],pattern=countryNames[w.id];return research?research.countries.filter(c=>names.some(n=>n.toLowerCase()===c.country.toLowerCase())||pattern?.test(c.country)):[]};
 const reportsFor=w=>(snapshot?.reports||[]).filter(x=>w.terms.test(x.title)).sort((a,b)=>Date.parse(b.published)-Date.parse(a.published));
 const assessment=()=>cfrData?.theaters?.[selected.id]||null;
 const annualRows=()=>{const names=THEATERS[selected.id].names.map(n=>n.toLowerCase());return (history?.rows||[]).filter(x=>names.includes(x.country.toLowerCase())).sort((a,b)=>b.year-a.year||a.country.localeCompare(b.country))};
 const brief=()=>assessment()?.url||(THEATERS[selected.id].cfr?CFR+'/conflict/'+THEATERS[selected.id].cfr:cfrDashboard);
 const freshness=(date,failed,maxAge)=>{const age=Date.now()-Date.parse(date);return !Number.isFinite(age)?'missing':failed||age>maxAge?'cached':'fresh'};
 const statusNode=(date,failed,maxAge,label)=>{const state=freshness(date,failed,maxAge),n=el('span',state==='fresh'?label:state==='cached'?'CACHED DATA':'NOT SYNCED','wr-live');n.dataset.state=state;return n};
 const scrollTo=(selector)=>root?.querySelector(selector)?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 let returnAction='';
 const openDrawer=kind=>{if(!drawerKind){previousFocus=sh.activeElement;returnAction=previousFocus?.textContent?.trim()||''}drawerKind=kind;paint()};
 const closeDrawer=()=>{drawerKind=null;zoom=1;paint();const replacement=Array.from(root?.querySelectorAll('.wr-actions button,.wr-source')||[]).find(b=>b.textContent.trim()===returnAction);if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});else replacement?.focus({preventScroll:true});previousFocus=null;returnAction=''};
 function stop(){requestEpoch++;if(timer!==null)clearInterval(timer);timer=null;if(clockTimer!==null)clearInterval(clockTimer);clockTimer=null;controller?.abort();controller=null;drawerKind=null;pageMode='global';shell()?.removeAttribute('data-war-page');host=null;root=null;heroId=null}
 function fatalityPanel(){
 const panel=el('section',undefined,'wr-panel wr-fatality-panel');
 panel.append(el('h2','Male Casualties'),el('p',selected.title+' · Fatality records only','wr-muted'));
 const rows=(fatalityData?.records||[]).filter(r=>r.theater===selected.id&&r.sex==='men');
 const countries=fatalityCountries(selected.id,rows);
 const countryGrid=el('div',undefined,'wr-fatality-countries');
 for(const code of countries){
  const section=el('section',undefined,'wr-fatality-country');
  const head=el('h3',undefined,'wr-fatality-country-heading'),flag=el('span',countryFlag(code),'wr-fatality-flag');flag.setAttribute('aria-hidden','true');head.append(flag,el('span',countryLabel(code)));section.append(head);
  const grid=el('div',undefined,'wr-fatality-grid');
  for(const [group,label] of [['military','Military men killed'],['civilian','Adult civilian men killed']]){
   const box=el('section',undefined,'wr-fatality-card');box.append(el('h3',label));
   const entries=rows.filter(r=>r.countryCode===code&&r.group===group).sort((a,b)=>b.through.localeCompare(a.through));
   if(!entries.length)box.append(el('strong','Data unavailable','wr-fatality-number'),el('p','No reviewed figure for this category.','wr-muted'));
   for(const r of entries){const item=el('div',undefined,'wr-fatality-entry');item.append(el('strong',r.count.toLocaleString(),'wr-fatality-number'),el('p',r.population+' · '+r.status),el('p','Country basis: '+r.countryBasis,'wr-muted'),el('p',r.from+' to '+r.through,'wr-muted'),el('p',r.note,'wr-muted'),link(r.source+' ↗',r.url,'wr-action'));box.append(item)}
   grid.append(box);
  }
  section.append(grid);countryGrid.append(section);
 }
 if(!countries.length)countryGrid.append(el('p','No reviewed country classifications available.','wr-muted'));
 panel.append(countryGrid,el('p','Men only. Figures may overlap, differ in coverage and be revised. Do not combine overlapping estimates. Location is not nationality. Missing persons and injuries are excluded. No sex or country is inferred.','wr-muted'),el('p',fatalityFailed?'Fatality source refresh unavailable; displayed records may be cached.':fatalityData?'Reviewed snapshot dated '+fatalityData.updatedAt.slice(0,10)+'; reporting dates shown per record.':'Awaiting reviewed fatality data.','wr-freshness'),el('p','BLACKCELL INTELLIGENCE ARCHIVE · Historical preservation','wr-muted'));
 if(casualtyRegistry?.theater===selected.id){
  const sources=el('details',undefined,'wr-fatality-country');sources.append(el('summary','Casualty Intelligence Sources'),el('p','Public source registry · Review required before any new figures are accepted. Scheduled checks require private server activation.','wr-muted'));
  for(const s of casualtyRegistry.sources){const item=el('div',undefined,'wr-fatality-entry');item.append(link(s.name+' ↗',s.url,'wr-action'),el('p',s.eligibility,'wr-muted'),el('p','Proposed check interval: '+(s.intervalMinutes===1440?'daily':s.intervalMinutes+' minutes'),'wr-muted'));sources.append(item)}
  panel.append(sources);
 }
 return panel
 }
 function paint(){
 if(!host?.isConnected||disposed)return;
 if(!root){root=el('section',undefined,'bc-war');host.replaceChildren(root)}else if(!root.isConnected)host.replaceChildren(root);
 root.dataset.route=pageMode==='theater'?'/theater/'+routeName(selected):(scope==='monitor'?'/conflict-monitor':'/intel');root.dataset.scope=scope;shell()?.setAttribute('data-war-page',pageMode);root.dataset.page=pageMode;
 const rows=scopedWatch().filter(matches),top=el('div',undefined,'wr-top'),hero=el('section',undefined,'wr-hero'),side=el('aside',undefined,'wr-side');

 const previousArt=root.querySelector('.wr-hero-image:not(.wr-outgoing)'),theater=THEATERS[selected.id],latest=reportsFor(selected)[0],cfr=assessment(),changed=heroId!==selected.id;heroId=selected.id;hero.dataset.changed=String(changed);
 if(theater.art){const heroArt=image(theater.art,'wr-hero-image');heroArt.alt='AI-generated illustrative theater artwork';heroArt.loading='eager';heroArt.decoding='async';hero.dataset.art=heroIsHD(selected)?'hd':'card';heroArt.onerror=artFallback(heroArt,theater.fallbackArt,()=>{hero.dataset.art='none';heroArt.remove()});hero.append(heroArt);
 if(selected.id==='ukraine'&&window.matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)').matches){hero.onpointermove=e=>{const b=hero.getBoundingClientRect();const x=(e.clientX-b.left)/Math.max(b.width,1)-.5,y=(e.clientY-b.top)/Math.max(b.height,1)-.5;heroArt.style.setProperty('--wr-dx',(-x*1.2)+'%');heroArt.style.setProperty('--wr-dy',(-y*1.2)+'%')};hero.onpointerleave=()=>{heroArt.style.setProperty('--wr-dx','0%');heroArt.style.setProperty('--wr-dy','0%')}}
 }else hero.dataset.art='none';
 if(changed&&previousArt&&previousArt.complete&&previousArt.naturalWidth&&window.matchMedia('(prefers-reduced-motion:no-preference)').matches){const outgoing=previousArt.cloneNode(false);outgoing.classList.add('wr-outgoing');outgoing.alt='';outgoing.setAttribute('aria-hidden','true');outgoing.removeAttribute('style');outgoing.onanimationend=()=>outgoing.remove();hero.append(outgoing)}
 hero.append(el('div','WAR ROOM // '+selected.region.toUpperCase(),'wr-eyebrow'),el('h1',selected.title));
 const sub=el('div',undefined,'wr-sub');sub.append(el('span',selected.type+' · '),el('span',durationLabel(theater.start),'wr-duration'));hero.append(sub,el('p',theater.summary));
 const actions=el('div',undefined,'wr-actions');actions.append(btn('Theater overview',()=>{root.querySelector('.wr-theater-content')?.scrollIntoView({block:'start',behavior:'smooth'})},'wr-action wr-primary'),btn('Conflict map',()=>openDrawer('atlas'),'wr-action'),btn('Latest reports',()=>openDrawer('reports'),'wr-action'),btn('UCDP data',()=>openDrawer('research'),'wr-action'));hero.append(actions);
 const overview=el('section',undefined,'wr-panel');overview.append(el('h3','Conflict overview'));const meta=el('div',undefined,'wr-meta');
 for(const [k,v] of [['Focus',selected.title],['Region',selected.region],['Type',selected.type],[theater.startLabel||'Historical phase',theater.start||'Multiple phases'],['Escalation assessment',cfr?cfr.status+' · CFR'+(freshness(cfr.checkedAt,cfrFailed||cfrData.failed?.includes(selected.id),172800000)==='fresh'?'':' (cached)'):'Not available — CFR assessment pending']]){const row=el('div',undefined,'wr-meta-row');row.append(el('span',k),el('strong',v));meta.append(row)}overview.append(meta);
 const liveRow=el('div',undefined,'wr-source-status');liveRow.append(statusNode(snapshot?.updatedAt,newsFailed,7200000,'FEED CURRENT'),el('span','Synced '+relativeTime(snapshot?.updatedAt)));overview.append(liveRow);
 const actors=el('div',undefined,'wr-actors');for(const [label,code] of theater.actors){const chip=code&&typeof options.onArchive==='function'?btn(label,()=>options.onArchive(code),'wr-actor'):el('span',label,'wr-actor');if(code)chip.title='Browse country archive (not actor identification)';actors.append(chip)}overview.append(el('p','Primary actors / related archives','wr-muted'),actors);
 const sources=el('section',undefined,'wr-panel');sources.append(el('h3','Data sources'),el('p','Artwork is AI-generated for illustration, not documentary photography.','wr-muted'));
 const configs=[['UCDP','Uppsala Conflict Data Program',research?('Candidate '+research.version+' · '+research.period):'Awaiting first release sync','research',research?.checkedAt,researchFailed,172800000,'RELEASE CHECKED'],['CFR','Council on Foreign Relations',cfr?cfr.status+' · editorial assessment':'Official tracker · assessment import pending','cfr',cfr?.checkedAt,cfrFailed||cfrData?.failed?.includes(selected.id),172800000,'CHECKED'],['UN','United Nations News',latest?latest.title:'No matching headline in imported feed','reports',snapshot?.updatedAt,newsFailed,7200000,'FEED CURRENT']];
 for(const [short,title,desc,kind,date,failed,age,label] of configs){const row=btn('',()=>openDrawer(kind),'wr-source'),copy=el('div',undefined,'wr-source-copy');copy.append(el('strong',title),el('small',desc),statusNode(date,failed,age,label),el('small',relativeTime(date)));row.append(el('b',short),copy,el('span','›','wr-source-arrow'));sources.append(row)}
 const sync=btn(controller?'Refreshing…':'Refresh source snapshots',()=>void refresh(),'wr-action');sync.disabled=!!controller;sync.dataset.sourceRefresh='1';sources.append(sync);
 side.append(overview,sources);top.append(hero,side);
 let mapPanel=null;
 // Geographic overview is available only when explicitly opened from a theater.
 if(pageMode==='theater'&&drawerKind==='atlas'){
 mapPanel=el('section',undefined,'wr-panel wr-map-panel');const mapHead=el('div',undefined,'wr-heading');mapHead.append(el('h2','Regional geographic overview'),el('span','Equal Earth projection · Country overview','wr-muted'));mapPanel.append(mapHead);
 const map=el('div',undefined,'wr-map'),atlas=el('div',undefined,'wr-atlas-layer'),mapImg=image('world-equal-earth.svg');mapImg.alt='Equal Earth world atlas with generalized Natural Earth country borders';atlas.append(mapImg);map.append(atlas);const updateCamera=()=>{const edge=(zoom-1)*50,clamp=n=>Math.max(-edge,Math.min(edge,n)),x=clamp((50-selected.x)*zoom),y=clamp((50-selected.y)*zoom);atlas.style.transformOrigin='center';atlas.style.transform='translate('+x+'%, '+y+'%) scale('+zoom+')'};updateCamera();const tools=el('div',undefined,'wr-map-toolbar');for(const [label,title,change] of [['+','Zoom in',()=>Math.min(2.2,zoom+.25)],['−','Zoom out',()=>Math.max(1,zoom-.25)],['⤢','Reset zoom',()=>1]]){const b=btn(label,()=>{zoom=change();updateCamera()});b.setAttribute('aria-label',title);tools.append(b)}mapHead.append(tools);map.dataset.ready='false';mapImg.onload=()=>map.dataset.ready='true';mapImg.onerror=()=>{mapImg.remove();map.append(el('p','Map artwork awaiting installation. Use the conflict list below or the linked source tracker.','wr-map-empty'))};
 for(const w of (pageMode==='theater'?[selected]:rows)){const b=btn('',()=>{if(pageMode==='global')openTheater(w);else{zoom=1.5;updateCamera()}},'wr-marker');b.style.left=w.x+'%';b.style.top=w.y+'%';const matched=countryResearch(w);b.title=w.title+(matched.length&&research?' · UCDP '+research.period+' candidate events: '+matched.reduce((n,c)=>n+c.events,0).toLocaleString():'');b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(w===selected));atlas.append(b)}
 const atlasFooter=el('div',undefined,'wr-atlas-footer');atlasFooter.append(el('span','Country watchlist','wr-map-key'),el('span','Equal Earth · Natural Earth 1:110m · Generalized boundaries, not territorial control','wr-muted'));const geoSummary=el('div',undefined,'wr-details');geoSummary.append(el('strong',selected.title),el('span',selected.region),link('CFR brief ↗',brief(),'wr-action'));mapPanel.append(map,atlasFooter,geoSummary,el('p','Markers refer to broad country or regional locations. They do not indicate live incidents, front lines or troop movements.','wr-map-note'));
 }
 const theaters=el('section'),th=el('div',undefined,'wr-heading'),filters=el('div',undefined,'wr-filter');th.append(el('h2',scope==='monitor'?'Conflict monitor watchlist':'Conflict watchlist'));if(scope==='monitor'){const typeSelect=el('select');typeSelect.setAttribute('aria-label','Filter conflict category');for(const type of ['All',...monitorTypes]){const o=el('option',type==='All'?'All categories':type);o.value=type;typeSelect.append(o)}typeSelect.value=category;typeSelect.onchange=()=>{category=typeSelect.value;region='All';const first=scopedWatch().find(matches);if(first&&!matches(selected)){selected=first;selections[scope]=first}paint()};filters.append(typeSelect)}const regionSelect=el('select');regionSelect.setAttribute('aria-label','Filter conflict region');for(const r of ['All',...new Set(scopedWatch().filter(w=>category==='All'||w.type===category).map(w=>w.region))]){const o=el('option',r==='All'?'All regions':r);o.value=r;regionSelect.append(o)}regionSelect.value=region;regionSelect.onchange=()=>{region=regionSelect.value;const first=scopedWatch().find(matches);if(first&&!matches(selected)){selected=first;selections[scope]=first}paint()};filters.append(regionSelect);th.append(filters);theaters.append(th);const cards=el('div',undefined,'wr-cards');for(const w of rows){const b=btn('',()=>select(w),'wr-card');if(['ukraine','israel-palestine','sudan','myanmar','drc','yemen'].includes(w.id)){const config=THEATERS[w.id],cardArt=image(config.cardArt||w.id+'.webp'+(w.id==='ukraine'?'?v=20261214-hd2':''));cardArt.onerror=artFallback(cardArt,config.fallbackArt,()=>cardArt.remove());b.append(cardArt)}b.append(el('strong',w.title),el('small',w.type+' · '+w.region),el('small',w===selected?'SELECTED CONFLICT':'SELECT CONFLICT →','wr-card-open'));b.setAttribute('aria-pressed',String(w===selected));cards.append(b)}if(!rows.length)cards.append(el('p','No matching conflicts.','wr-muted'));theaters.append(cards);
 const detail=el('section',undefined,'wr-panel wr-detail-panel');detail.append(el('h3',selected.title));const dt=el('div',undefined,'wr-details');dt.append(el('span',selected.region+' · '+selected.type),link('Conflict tracker ↗',CFR,'wr-action'),link('Research datasets ↗',UCDP,'wr-action'));detail.append(dt);const selectedResearch=countryResearch(selected);if(selectedResearch.length)detail.append(el('p','UCDP '+research.period+' · '+selectedResearch.map(c=>c.country+': '+c.events.toLocaleString()+' coded candidate events').join(' · ')+' · monthly research, not live incidents.','wr-source-state'));
 const researchPanel=el('section',undefined,'wr-panel'),researchHead=el('div',undefined,'wr-research-head');researchHead.append(el('h2','UCDP research data'),link('Official dataset ↗','https://ucdp.uu.se/downloads/','wr-action'));researchPanel.append(researchHead,el('p',selected.title+' · Related country records','wr-source-state'),el('p',researchState,'wr-source-state'));
 if(research){const scoped=countryResearch(selected),stats=el('div',undefined,'wr-research-stats');for(const [label,value] of [['Release month',research.period],['Matched country records',scoped.length],['Candidate events in matched records',scoped.length?scoped.reduce((n,c)=>n+c.events,0):'No matching records']]){const cell=el('div',undefined,'wr-research-stat');cell.append(el('b',typeof value==='number'?value.toLocaleString():value),el('small',label));stats.append(cell)}researchPanel.append(stats);
 const table=el('div',undefined,'wr-country-table');const row=values=>{const line=el('div',undefined,'wr-country-line');for(const v of values)line.append(el('span',String(v)));return line};table.append(row(['Country','Region','Events']));for(const c of scoped)table.append(row([c.country,c.region,c.events.toLocaleString()]));if(scoped.length)researchPanel.append(table);else researchPanel.append(el('p','No matching country records in the current release.','wr-muted'));
 researchPanel.append(el('p','Matched records are country-level and may include other conflicts. Monthly candidate records are preliminary, not live incidents or conflict-specific totals. Source: Uppsala Conflict Data Program (UCDP), Candidate Events Dataset '+research.version+'; Hegre et al. (2020), Research & Politics.','wr-source-state'))}
 else researchPanel.append(el('p','The automatic release importer has not supplied a verified dataset yet. No research totals are fabricated.','wr-source-state'));
 const dataLinks=el('div',undefined,'wr-data-links');dataLinks.append(link('CFR interactive dashboard ↗','https://www.cfr.org/global-conflict-tracker/dashboard','wr-action'),link('CFR conflict map ↗',CFR,'wr-action'),link('UCDP conflict encyclopedia ↗',UCDP,'wr-action'),link('UCDP charts & maps ↗','https://ucdp.uu.se/downloads/charts/','wr-action'));researchPanel.append(dataLinks);
 const reports=el('section',undefined,'wr-panel wr-report-panel'),rh=el('div',undefined,'wr-heading');rh.append(el('h2','Latest developments'),btn('Refresh reports',()=>void refresh(),'wr-action'));reports.append(rh,el('p',refreshState,'wr-refresh'));
 const news=el('div',undefined,'wr-news');const items=reportsFor(selected).slice(0,15);
 for(const item of items){const a=link('',item.url);a.append(el('strong',item.title),el('time','UN News · '+new Date(item.published).toLocaleString()));news.append(a)}
 if(!items.length)news.append(el('p','No matching reports in the latest downloaded feed. See the original sources for further coverage.','wr-muted'));reports.append(news);
 
 const existing=root.querySelector('dialog.wr-command-dialog');const savedDialogScroll=existing?.dataset.kind===drawerKind?existing.scrollTop:0;if(existing?.open)existing.close();
 
 if(pageMode==='theater'){
 const nav=el('nav',undefined,'wr-command-nav');nav.setAttribute('aria-label','Theater navigation');const back=btn(scope==='monitor'?'← BACK TO CONFLICT MONITOR':'← BACK TO GLOBAL COMMAND',backToGlobal,'wr-action');const picker=el('select');picker.setAttribute('aria-label','Switch theater');for(const w of scopedWatch()){const opt=el('option',w.title);opt.value=w.id;picker.append(opt)}picker.value=selected.id;picker.onchange=()=>{const next=scopedWatch().find(w=>w.id===picker.value);if(next)openTheater(next)};
 const clock=el('time',undefined,'wr-command-clock');clock.dataset.warClock='1';nav.append(back,picker,el('span','BLACKCELL / THEATERS / '+routeName(selected).toUpperCase(),'wr-command-path'),clock);
 const content=el('div',undefined,'wr-theater-content'),left=el('div',undefined,'wr-theater-main'),rail=el('aside',undefined,'wr-theater-rail');content.append(left,rail);
 const matrix=el('section',undefined,'wr-panel wr-uniform-matrix');matrix.append(el('h3','Uniform & historical reference archives'),el('p','Browse verified private country collections. Country tags do not establish current force composition.','wr-muted'));const matrixGrid=el('div',undefined,'wr-matrix-grid');for(const [label,code] of theater.actors){const card=el('div',undefined,'wr-matrix-card');card.append(el('span',code||'REFERENCE','wr-matrix-code'),el('strong',label));if(code&&typeof options.onArchive==='function')card.append(btn('Open uniform archive ↗',()=>options.onArchive(code),'wr-action'));else card.append(el('small','Historical actor context · no separate country archive','wr-muted'));matrixGrid.append(card)}matrix.append(matrixGrid);
 const historical=el('section',undefined,'wr-panel');historical.append(el('h3','Historical research & geography'),el('p',researchState,'wr-freshness'));const scoped=countryResearch(selected);for(const c of scoped){const row=el('div',undefined,'wr-meta-row');row.append(el('span',c.country+' · '+research.period),el('strong',c.events.toLocaleString()+' candidate events'));historical.append(row)}if(!scoped.length)historical.append(el('p','No matching country records in the current monthly release.','wr-muted'));const researchActions=el('div',undefined,'wr-actions');researchActions.append(btn('Historical dataset',()=>openDrawer('research'),'wr-action'),btn('CFR assessment',()=>openDrawer('cfr'),'wr-action'),link('Official brief ↗',brief(),'wr-action'));historical.append(researchActions);
 const facts=el('div',undefined,'wr-theater-facts');facts.append(overview,matrix,historical);left.append(facts);rail.append(reports,sources);root.replaceChildren(nav,hero,fatalityPanel(),content);tickClock();
 }else{
 const command=el('section',undefined,'wr-global-command'),heading=el('div');heading.append(el('div','BLACKCELL / UNIFORM DOMINION','wr-muted'),el('h1',scope==='monitor'?'CONFLICT MONITOR':'GLOBAL COMMAND'),el('p',scope==='monitor'?'Civil wars, territorial disputes and criminal violence. Select a conflict to update this dashboard.':'Interstate wars and other armed conflicts. Select a conflict to update this dashboard.','wr-muted'));const quick=el('div',undefined,'wr-global-actions');if(typeof options.onNavigate==='function')for(const [label,route] of [[scope==='monitor'?'War Room':'Conflict Monitor',scope==='monitor'?'warroom':'conflictmonitor'],['Media vault','home'],['Photos','photos'],['Videos','videos'],['Collections','collections']])quick.append(btn(label,()=>options.onNavigate(route),'wr-action'));command.append(heading,quick);
 const featured=el('section',undefined,'wr-hero wr-featured');featured.dataset.art=theater.art?(heroIsHD(selected)?'hd':'card'):'none';
 if(theater.art){const featuredArt=image(theater.art,'wr-hero-image');featuredArt.alt='AI-generated illustration of the selected conflict';featuredArt.loading='eager';featuredArt.decoding='async';featuredArt.onerror=artFallback(featuredArt,theater.fallbackArt,()=>{featured.dataset.art='none';featuredArt.remove()});featured.append(featuredArt)}
 featured.append(el('span','SELECTED CONFLICT / '+selected.region.toUpperCase(),'wr-eyebrow'),el('span',selected.title,'wr-featured-title'),el('span',durationLabel(theater.start)+' · '+(theater.startLabel||selected.type),'wr-sub'),el('p',theater.summary));const entry=el('div',undefined,'wr-actions');entry.append(btn('ENTER THEATER COMMAND →',()=>openTheater(selected),'wr-action wr-primary'));featured.append(entry);
 root.replaceChildren(command,featured,theaters,side,researchPanel,reports);
 }

 if(drawerKind){const dialog=el('dialog',undefined,'wr-command-dialog');dialog.dataset.kind=drawerKind;dialog.setAttribute('aria-label','Theater source panel');const header=el('div',undefined,'wr-dialog-head'),body=el('div',undefined,'wr-dialog-body');const names={atlas:'Regional geographic overview',research:'UCDP research',reports:'UN News reports',cfr:'CFR editorial assessment'};header.append(el('h2',names[drawerKind]||'Sources'),btn('Close ×',closeDrawer));dialog.append(header,body);body.append(el('h3',selected.title));
 if(drawerKind==='atlas'&&mapPanel){body.append(mapPanel);body.append(el('p','Generalized country-level geography only. No current force positions, incident coordinates or operational layers.','wr-muted'))}
 if(drawerKind==='reports'){body.append(reports,link('Open UN News ↗',UN,'wr-action'))}
 if(drawerKind==='research'){const scoped=countryResearch(selected);body.append(el('p',researchState,'wr-freshness'));if(scoped.length){for(const c of scoped){const row=el('div',undefined,'wr-meta-row');row.append(el('span',c.country+' · '+research.period),el('strong',c.events.toLocaleString()+' candidate events'));body.append(row)}}else body.append(el('p','No country-level match in the current release.','wr-muted'));const annual=annualRows();body.append(el('h3','Historical organized violence by country and year'));if(annual.length){body.append(el('p','UCDP '+history.version+' · '+(historyFailed?'Cached · ':'Checked ')+relativeTime(history.checkedAt)+'. Country-year best estimates, not a conflict-specific death toll.','wr-freshness'));const table=el('div',undefined,'wr-country-table wr-history-table');const addRow=values=>{const row=el('div',undefined,'wr-country-line');for(const v of values)row.append(el('span',String(v)));table.append(row)};addRow(['Country','Year','State-based','Non-state','One-sided','Total']);for(const row of annual){addRow([row.country,row.year,row.stateBased.toLocaleString(),row.nonState.toLocaleString(),row.oneSided.toLocaleString(),(row.stateBased+row.nonState+row.oneSided).toLocaleString()])}body.append(table)}else body.append(el('p','Verified annual country-year records are not available for this selection yet. No values are estimated.','wr-muted'));body.append(el('p','Primary actor labels are historical context; the country-year series is not actor-specific or a count of individual attacks.','wr-muted'),link('UCDP official datasets ↗','https://ucdp.uu.se/downloads/','wr-action'),link('UCDP API documentation ↗','https://ucdp.uu.se/apidocs/','wr-action'),link('UCDP annual charts ↗','https://ucdp.uu.se/downloads/charts/','wr-action'))}
 if(drawerKind==='cfr'){body.append(el('p',cfr?cfr.status+' · checked '+relativeTime(cfr.checkedAt):'No automated assessment available yet.','wr-freshness'),el('p','CFR status is an editorial assessment, not a measured seven-day escalation index.','wr-muted'),link('Read official conflict brief ↗',brief(),'wr-action'),link('CFR dashboard ↗',cfrDashboard,'wr-action'),link('CFR methodology ↗',CFR+'/methodology','wr-action'))}
 const refreshButton=btn(controller?'Refreshing…':'Refresh available source snapshots',()=>void refresh(),'wr-action');refreshButton.dataset.sourceRefresh='1';refreshButton.disabled=!!controller;body.append(refreshButton);dialog.oncancel=e=>{e.preventDefault();closeDrawer()};root.append(dialog);try{dialog.showModal()}catch{dialog.setAttribute('open','')}dialog.scrollTop=savedDialogScroll||0}

 }
 async function loadSnapshot(name,signal,valid){
 // Fetch only the explicitly public conflict snapshots. No user data or credentials.
 const urls=["https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/main/assets/war-room/"+name,new URL('./assets/war-room/'+name,import.meta.url).href];
 let last;
 for(const url of urls){try{const response=await fetch(url,{cache:'no-store',signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!response.ok)throw Error('HTTP '+response.status);const value=await response.json();if(!valid(value))throw Error('Source snapshot pending');return value}catch(error){last=error;if(signal.aborted)break}}
 throw last||Error('No snapshot');
 }
 async function refresh(){if(disposed||!host?.isConnected||controller)return;const ac=new AbortController(),epoch=++requestEpoch;controller=ac;const timeout=setTimeout(()=>ac.abort(),20000);
 try{
 for(const b of root?.querySelectorAll('[data-source-refresh]')||[]){b.disabled=true;b.textContent='Refreshing…'}
 const [news,monthly,editorial,annual,fatalities,registry]=await Promise.allSettled([
 loadSnapshot('feed.json',ac.signal,d=>Number.isFinite(Date.parse(d?.updatedAt))&&Array.isArray(d.reports)),
 loadSnapshot('research.json',ac.signal,x=>/^\d{2}\.0\.\d{1,2}$/.test(x?.version||'')&&/^\d{4}-\d{2}$/.test(x.period||'')&&Number.isFinite(Date.parse(x.checkedAt))&&Array.isArray(x.countries)&&Number.isSafeInteger(x.countryCount)&&Number.isSafeInteger(x.eventCount)),
 loadSnapshot('cfr.json',ac.signal,x=>Number.isFinite(Date.parse(x?.checkedAt))&&x.theaters&&typeof x.theaters==='object'),
 loadSnapshot('history.json',ac.signal,x=>/^\d{2}\.\d+$/.test(x?.version||'')&&Number.isFinite(Date.parse(x.checkedAt))&&Array.isArray(x.rows)),
 loadSnapshot('fatalities.json',ac.signal,x=>Number.isFinite(Date.parse(x?.updatedAt))&&Array.isArray(x.records)&&x.records.every(validFatalityRecord)),
 loadSnapshot('casualty-sources.json',ac.signal,x=>x?.theater==='ukraine'&&Array.isArray(x.sources)&&x.sources.every(s=>{try{return typeof s.name==='string'&&typeof s.eligibility==='string'&&Number.isSafeInteger(s.intervalMinutes)&&s.intervalMinutes>0&&new URL(s.url).protocol==='https:'&&!new URL(s.url).username&&!new URL(s.url).password}catch{return false}}))]);
 if(epoch!==requestEpoch||disposed||!host?.isConnected)return;
 if(registry.status==='fulfilled')casualtyRegistry=registry.value;
 fatalityFailed=fatalities.status!=='fulfilled';if(!fatalityFailed)fatalityData=fatalities.value;
 newsFailed=news.status!=='fulfilled';researchFailed=monthly.status!=='fulfilled';cfrFailed=editorial.status!=='fulfilled';
 if(!newsFailed){const d=news.value;snapshot={updatedAt:d.updatedAt,reports:d.reports.filter(x=>{try{return typeof x.title==='string'&&Number.isFinite(Date.parse(x.published))&&new URL(x.url).protocol==='https:'&&new URL(x.url).hostname==='news.un.org'}catch{return false}}).slice(0,150)};refreshState='UN News · '+(freshness(snapshot.updatedAt,false,7200000)==='fresh'?'Synced ':'Cached · ')+relativeTime(snapshot.updatedAt)}else refreshState=snapshot?'Refresh failed · cached UN News · '+relativeTime(snapshot.updatedAt):'UN News source unavailable';
 if(!researchFailed){const x=monthly.value;research={...x,countries:x.countries.filter(c=>typeof c.country==='string'&&typeof c.region==='string'&&Number.isSafeInteger(c.events)&&c.events>=0)};researchState='Candidate '+x.version+' · '+x.period+' · Checked '+relativeTime(x.checkedAt)}else researchState=research?'Research refresh unavailable · showing release '+research.version:'Awaiting first UCDP release';
 if(!cfrFailed){const x=editorial.value,theaters={};for(const [id,row] of Object.entries(x.theaters)){try{const u=new URL(row.url);if(THEATERS[id]&&['Worsening','Unchanging','Improving','Developing'].includes(row.status)&&u.protocol==='https:'&&u.hostname==='www.cfr.org'&&u.pathname.startsWith('/global-conflict-tracker/conflict/'))theaters[id]={status:row.status,url:u.href,checkedAt:row.checkedAt}}catch{}}cfrData={checkedAt:x.checkedAt,theaters,failed:Array.isArray(x.failed)?x.failed:[]}}
 historyFailed=annual.status!=='fulfilled';if(!historyFailed){const h=annual.value;history={version:h.version,checkedAt:h.checkedAt,rows:h.rows.filter(x=>typeof x.country==='string'&&Number.isSafeInteger(x.year)&&x.year>=1989&&x.year<new Date().getUTCFullYear()&&[x.stateBased,x.nonState,x.oneSided].every(n=>Number.isSafeInteger(n)&&n>=0))}}
 }finally{clearTimeout(timeout);if(controller===ac)controller=null;if(epoch===requestEpoch&&host?.isConnected&&!disposed)paint()}
 }
 return {render(d,q,nextScope='armed'){host=d;query=String(q||'').toLowerCase();const target=nextScope==='monitor'?'monitor':'armed';if(scope!==target){scope=target;selected=selections[scope];region='All';category='All';pageMode='global';drawerKind=null;zoom=1;heroId=null;globalScroll=0}paint();if(clockTimer===null)clockTimer=setInterval(tickClock,1000);if(timer===null){void refresh();timer=setInterval(()=>void refresh(),300000)}},stop,dispose(){disposed=true;stop();css.remove()}};
}
