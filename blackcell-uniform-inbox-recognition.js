/* Uniform Dominion intake intelligence. No API calls or image recognition in this module.
 * Only descriptive metadata and explicit organization words support country/service suggestions.
 * GPS, camera model, creator and a person's appearance are never treated as uniform nationality.
 */
const LIMIT=4*1024*1024, decoder=new TextDecoder('utf-8');
export const normalize=value=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const phrase=(text,term)=>(' '+text+' ').includes(' '+normalize(term)+' ');
const safe=value=>String(value??'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,1200);
const groups=[
 ['Military',['military','armed forces','army','marine corps','royal marines','navy','air force','space force','coast guard','national guard','bundeswehr','soldier','wehrmacht','jsdf','usmc','usaf','usn']],
 ['Law Enforcement',['police','law enforcement','sheriff','highway patrol','constabulary','gendarmerie','nypd','lapd','rcmp','carabinieri','polizei']],
 ['Fire & Rescue',['fire department','fire brigade','fire service','firefighter','fire fighting','fire rescue','feuerwehr','turnout gear']],
 ['EMS',['emergency medical services','paramedic','ambulance','emergency medical technician','ems','emt']],
 ['Aviation',['airline pilot','airline captain','flight attendant','cabin crew','civil aviation','airline flight crew','commercial pilot']],
 ['Corrections',['corrections officer','correctional officer','corrections','prison officer','prison guard','detention officer','jail officer']],
 ['Security',['private security','security guard','security officer','protective services']],
 ['Other Uniforms',['ceremonial service','public service uniform']]
];
const named=[
 ['US','Military','U.S. Army',['us army','u s army','united states army']],
 ['US','Military','U.S. Marine Corps',['usmc','us marine corps','u s marine corps','united states marine corps']],
 ['US','Military','U.S. Navy',['us navy','u s navy','united states navy']],
 ['US','Military','U.S. Air Force',['usaf','us air force','u s air force','united states air force']],
 ['US','Military','U.S. Space Force',['us space force','u s space force','united states space force']],
 ['US','Military','U.S. Coast Guard',['us coast guard','u s coast guard','united states coast guard']],
 ['US','Law Enforcement','Municipal police',['nypd','lapd','new york city police department','los angeles police department']],
 ['GB','Military','British Army',['british army']],
 ['GB','Military','Royal Navy',['royal navy']],
 ['GB','Military','Royal Marines',['royal marines']],
 ['GB','Military','Royal Air Force',['royal air force','raf']],
 ['GB','Law Enforcement','Municipal / local police',['metropolitan police service']],
 ['CA','Military','Canadian Army',['canadian army']],
 ['CA','Military','Royal Canadian Navy',['royal canadian navy']],
 ['CA','Military','Royal Canadian Air Force',['royal canadian air force']],
 ['CA','Law Enforcement','National / federal police',['rcmp','royal canadian mounted police']],
 ['AU','Military','Australian Army',['australian army']],
 ['AU','Military','Royal Australian Navy',['royal australian navy']],
 ['AU','Military','Royal Australian Air Force',['royal australian air force']],
 ['DE','Military','',['bundeswehr']],
 ['DE','Military','Luftwaffe (Air Force)',['luftwaffe']],
 ['FR','Military','Armée de Terre (Army)',['armee de terre','french army']],
 ['JP','Military','',['jsdf','japan self defense forces']],
 ['IT','Military','Carabinieri',['italian carabinieri']],
 ['KR','Military','Republic of Korea Army',['rok army','republic of korea army','south korean army']]
];
const countryAliases={US:['usa','united states of america','american'],GB:['uk','united kingdom','great britain','british','england','scotland','wales'],CA:['canadian'],AU:['australian'],DE:['deutschland','german'],FR:['french'],JP:['japanese'],IT:['italian'],KR:['south korean','republic of korea'],KP:['north korean'],NZ:['new zealand'],UA:['ukrainian'],PL:['polish'],ES:['spanish'],RU:['russian federation','russian'],BR:['brazilian'],IN:['indian'],CN:['chinese'],ZA:['south african'],NL:['dutch'],PH:['filipino'],SE:['swedish'],NO:['norwegian'],FI:['finnish']};
const styleRules=[
 ['BDU',['bdu','battle dress uniform']],['Ceremonial',['ceremonial uniform','parade uniform']],['Formal',['dress uniform','formal uniform']],['Physical Training',['physical training uniform','pt uniform']],['Patrol',['patrol uniform']],['Turnout Gear',['turnout gear','bunker gear']],['Station Wear',['station wear']],['Flight Suit',['flight suit']],['Flight Medic',['flight medic']],['Tactical',['tactical uniform']],['Service',['service uniform','service dress']]
];
export function suggestUniform({filename='',folder='',metadata=[],ocr='',visual=null,countries=[],allowedBranches=()=>[],styles={}}={}){
 const fields=[['Filename',filename],['Folder',folder],...metadata.map(x=>['Embedded description',x]),['Visible lettering',ocr]].map(([source,value])=>({source,text:normalize(safe(value))})).filter(x=>x.text);
 const all=fields.map(x=>x.text).join(' '), evidence=new Set(), countryHits=new Set(), categories=new Set(), branchHits=new Set();
 for(const {source,text} of fields){
  const matches=named.filter(row=>row[3].some(x=>phrase(text,x)));
  for(const [country,category,branch,aliases] of matches){countryHits.add(country);categories.add(category);if(branch)branchHits.add(branch);evidence.add(source+': '+aliases.find(x=>phrase(text,x)))}
  // Resolve overlapping country names (South Korea vs Korea; Guinea vs Guinea-Bissau).
  const candidates=[];
  for(const [code,label] of countries)if(code!=='ZZ')for(const term of [label,...(countryAliases[code]||[])]){const norm=normalize(term);if(norm.length>=3&&phrase(text,norm))candidates.push({code,term:norm})}
  candidates.sort((a,b)=>b.term.length-a.term.length);
  const accepted=[];
  for(const c of candidates){if(accepted.some(a=>a.code!==c.code&&a.term!==c.term&&phrase(a.term,c.term)))continue;accepted.push(c);countryHits.add(c.code);evidence.add(source+': '+c.term)}
  for(const [category,terms] of groups){const hit=terms.find(term=>phrase(text,term));if(hit){categories.add(category);evidence.add(source+': '+hit)}}
 }
 const country=countryHits.size===1?[...countryHits][0]:null;
 const textCategory=categories.size===1?[...categories][0]:null;
 // Image model scores are relative ranking, not reliable proof of identity.
 const visualCategory=visual&&groups.some(([k])=>k===visual.category)&&Number.isFinite(visual.score)&&visual.score>=.40&&visual.margin>=.12?visual.category:null;
 const category=textCategory||(!categories.size?visualCategory:null);
 const conflict=countryHits.size>1||categories.size>1||!!(textCategory&&visualCategory&&textCategory!==visualCategory);
 const branch=country&&category&&branchHits.size===1&&allowedBranches(country,category).includes([...branchHits][0])?[...branchHits][0]:'Unassigned';
 const allowed=styles[category]||[];
 const matchedStyles=styleRules.filter(([style,terms])=>allowed.includes(style)&&terms.some(term=>phrase(all,term))).map(([style])=>style);
 const style=matchedStyles.length===1?matchedStyles[0]:'Unclassified';
 if(visualCategory)evidence.add('Image model: '+visualCategory+' (suggestion only)');
 // OCR and image rankings cannot make a batch match strong on their own.
 const strong=!!country&&!!textCategory&&!conflict&&(!ocr||(()=>{const base=suggestUniform({filename,folder,metadata,countries,allowedBranches,styles});return base.strong&&base.country===country&&base.category===textCategory})());
 return {country,category,branch,style,strong,conflict,evidence:[...evidence].slice(0,10),status:strong?'ready':country||category||conflict?'review':'unknown'};
}
function stringsFromExif(bytes){
 const out=[];if(bytes.length<14||decoder.decode(bytes.subarray(0,6))!=='Exif\0\0')return out;
 const v=new DataView(bytes.buffer,bytes.byteOffset+6,bytes.length-6);
 const little=v.getUint16(0)===0x4949;if(!little&&v.getUint16(0)!==0x4d4d)return out;
 if(v.getUint16(2,little)!==42)return out;
 const tags=new Set([0x010e,0x9c9b,0x9c9c,0x9c9e,0x9c9f,0x9286]);
 const seen=new Set();
 function visit(off,depth){
  if(depth>2||seen.has(off)||off<8||off+2>v.byteLength)return;seen.add(off);
  const n=v.getUint16(off,little);if(n>512||off+2+n*12>v.byteLength)return;
  for(let i=0;i<n;i++){
   const p=off+2+i*12,tag=v.getUint16(p,little),type=v.getUint16(p+2,little),count=v.getUint32(p+4,little);
   if(tag===0x8769){visit(v.getUint32(p+8,little),depth+1);continue}
   if(!tags.has(tag)||![1,2,7].includes(type)||!count||count>8192)continue;
   const pos=count<=4?p+8:v.getUint32(p+8,little);if(pos+count>v.byteLength)continue;
   const value=new Uint8Array(v.buffer,v.byteOffset+pos,count);
   const decoded=tag>=0x9c9b&&tag<=0x9c9f?new TextDecoder('utf-16le').decode(value):decoder.decode(value).replace(/^ASCII\0{3}/,'');
   const clean=safe(decoded);if(clean)out.push(clean)
  }
 }
 visit(v.getUint32(4,little),0);return out
}
function stringsFromXmp(bytes){
 const text=decoder.decode(bytes),out=[];
 // Only explicit descriptive properties; do not collect location or creator information.
 for(const m of text.matchAll(/<(dc:(?:title|description|subject)|photoshop:Headline|Iptc4xmpCore:Keywords)\b[^>]*>([\s\S]{0,16000}?)<\/\1>/gi)){
  const raw=m[2].replace(/<[^>]*>/g,' ').replace(/&(?:amp|lt|gt|quot|apos);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"}[x]||' '));
  const clean=safe(raw);if(clean)out.push(clean)
 }
 for(const m of text.matchAll(/(?:dc:(?:title|description|subject)|photoshop:Headline)\s*=\s*["']([^"']{1,1200})["']/gi))out.push(safe(m[1]));
 return out
}
function stringsFromIptc(bytes){
 const out=[];for(let p=0;p+5<=bytes.length;p++){
  if(bytes[p]!==0x1c||bytes[p+1]!==2||![5,25,105,120].includes(bytes[p+2]))continue;
  const len=bytes[p+3]*256+bytes[p+4];if(!len||len>8192||p+5+len>bytes.length)continue;
  out.push(safe(decoder.decode(bytes.subarray(p+5,p+5+len))));p+=4+len
 }return out
}
function jpeg(bytes){
 const out=[];if(bytes[0]!==255||bytes[1]!==216)return out;
 let p=2;while(p+4<=bytes.length&&bytes[p]===255){
  while(bytes[p]===255)p++;const marker=bytes[p++];if(marker===0xda||marker===0xd9||p+2>bytes.length)break;
  if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
  const len=bytes[p]*256+bytes[p+1];if(len<2||p+len>bytes.length)break;const payload=bytes.subarray(p+2,p+len);
  try{if(marker===0xe1){out.push(...stringsFromExif(payload));if(decoder.decode(payload.subarray(0,30)).includes('xap/1.0'))out.push(...stringsFromXmp(payload))}
  if(marker===0xed)out.push(...stringsFromIptc(payload));
  if(marker===0xfe)out.push(safe(decoder.decode(payload)))}catch{}
  p+=len
 }return out
}
function png(bytes){
 const out=[];if(bytes.length<8||bytes[0]!==137||decoder.decode(bytes.subarray(1,4))!=='PNG')return out;const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 for(let p=8;p+12<=bytes.length;){const len=v.getUint32(p),type=decoder.decode(bytes.subarray(p+4,p+8));if(len>bytes.length-p-12)break;const data=bytes.subarray(p+8,p+8+len);if(type==='tEXt'){const i=data.indexOf(0),key=normalize(decoder.decode(data.subarray(0,i)));if(i>0&&['title','description','keywords','comment','subject'].includes(key))out.push(safe(decoder.decode(data.subarray(i+1))))}else if(type==='iTXt'){const i=data.indexOf(0);if(i>0&&data[i+1]===0){const a=data.indexOf(0,i+3),b=data.indexOf(0,a+1);if(a>=0&&b>=0){const key=normalize(decoder.decode(data.subarray(0,i))),value=data.subarray(b+1);if(key==='xml com adobe xmp')out.push(...stringsFromXmp(value));else if(['title','description','keywords','comment','subject'].includes(key))out.push(safe(decoder.decode(value)))}}}p+=len+12}
 return out
}
function mp4(bytes){
 const out=[],v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),containers=new Set(['moov','udta','meta','ilst','©nam','©des','desc','ldes','©cmt','keyw']);
 function walk(start,end,depth,context=''){if(depth>6)return;let p=start,count=0;while(p+8<=end&&count++<5000){let len=v.getUint32(p),header=8;const type=String.fromCharCode(...bytes.subarray(p+4,p+8));if(len===1){if(p+16>end)break;const n=v.getBigUint64(p+8);if(n>BigInt(Number.MAX_SAFE_INTEGER))break;len=Number(n);header=16}if(!len)len=end-p;if(len<header||p+len>end)break;const content=p+header;
   if(containers.has(type))walk(content+(type==='meta'?4:0),p+len,depth+1,type);
   else if(type==='data'&&['©nam','©des','desc','ldes','©cmt','keyw'].includes(context)&&len>header+8&&len<header+8200){const kind=v.getUint32(content)&0xffffff;if(kind===1)out.push(safe(decoder.decode(bytes.subarray(content+8,p+len))))}
   p+=len
 }}
 walk(0,bytes.length,0);return out
}
export function descriptiveMetadata(input,type=''){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
 if(bytes.length>LIMIT)return [];
 const values=type==='image/jpeg'?jpeg(bytes):type==='image/png'?png(bytes):type.startsWith('video/')?mp4(bytes):[];
 return [...new Set(values.filter(Boolean))].slice(0,16)
}
