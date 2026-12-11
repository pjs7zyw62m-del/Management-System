import { corporateClient, corporateAuthorize } from '../corp-auth.js';
const table='corp_device_diagnostic_reports';
let sending=false;
function boundedReport(raw){
 const copy=JSON.parse(JSON.stringify(raw));
 // Keep actual numeric viewport/event samples and original schema; oldest
 // samples may be removed to respect the database size cap.
 const parts=Array.isArray(copy.reports)?copy.reports:[copy];
 const size=()=>new TextEncoder().encode(JSON.stringify(copy)).length;
 for(const p of parts){if(Array.isArray(p.events)&&p.events.length>300){p.omittedForSubmission=(p.omittedForSubmission||0)+p.events.length-300;p.events=p.events.slice(-300)}}
 while(size()>220000){
  const p=parts.filter(x=>Array.isArray(x.events)&&x.events.length>10).sort((a,b)=>b.events.length-a.events.length)[0];
  if(!p)throw Error('Report too large. Download the original JSON instead.');
  const remove=Math.min(50,p.events.length-10);p.events.splice(0,remove);p.omittedForSubmission=(p.omittedForSubmission||0)+remove;
 }
 return copy;
}
async function submit(raw,id){
 if(sending)throw Error('Submission already in progress.');
 if(!raw||!id)throw Error('Finish a diagnostic test first.');
 sending=true;
 try{
  const client=corporateClient();
  const auth=await corporateAuthorize(client,{allowLedgerOnly:true,classifyTransport:true});
  if(!auth.ok)throw Error('Sign into your approved BLACKCELL account first, then return to submit. You can still download your report.');
  const who=auth.member.display_name||'your BLACKCELL account';
  if(!confirm('Submit technical diagnostics to BLACKCELL Administration as '+who+'? The report does not include typed messages, passwords or photos.'))return false;
  const payload=boundedReport(raw);
  const result=await client.from(table).insert({client_report_id:id,payload});
  if(result.error){
   if(result.error.code==='23505'){
    const existing=await client.from(table).select('id').eq('user_id',auth.user.id).eq('client_report_id',id).maybeSingle();
    if(!existing.error&&existing.data)return true;
   }
   throw Error('Submission not confirmed. Your local report is retained; download it or try again.');
  }
  return true;
 }finally{sending=false}
}
window.BLACKCELL_DIAG_SUBMIT={submit};