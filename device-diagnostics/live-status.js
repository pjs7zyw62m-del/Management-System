/* Live diagnostic check-in. No status transmission before explicit consent. */
import {corporateClient,corporateAuthorize} from '../corp-auth.js';
const KEY='bc.device-test.live-status.v1',TABLE='corp_device_diagnostic_status',MAX=25*60*1000;
const phases=['opened','ready','starting','running','finished','submitting','submitted','error','canceled'];
const apps=['diagnostics','os','redline','imessage','browser','other'];
const errors=['recorder_unavailable','startup_failed','storage_failed','report_unavailable','submission_failed','connection_lost','app_recorder_failed'];
let chain=Promise.resolve();
function read(){try{const x=JSON.parse(localStorage.getItem(KEY));return x&&x.until>Date.now()&&x.until-Date.now()<=MAX&&x.uid&&x.id?x:null}catch{return null}}
function remember(x){localStorage.setItem(KEY,JSON.stringify(x))}
async function checkin(id){
 if(!confirm('Allow BLACKCELL Administration to see your diagnostic status, start/finish times, app category and technical error codes for this test? No messages, passwords, photos or browsing addresses are sent.'))return false;
 const a=await corporateAuthorize(corporateClient(),{allowLedgerOnly:true,classifyTransport:true});
 if(!a.ok)throw Error('Sign in to BLACKCELL first. Local diagnostics remain available.');
 remember({uid:a.user.id,id,until:Date.now()+MAX});
 const ok=await send('opened','diagnostics',null,id);
 if(ok)await send('ready','diagnostics',null,id);
 return ok;
}
async function write(phase,app,error,id){
 const s=read();if(!s||s.id!==id||!phases.includes(phase)||!apps.includes(app)||(error!==null&&!errors.includes(error)))return false;
 const client=corporateClient(),a=await corporateAuthorize(client,{allowLedgerOnly:true,classifyTransport:true});
 if(!a.ok||a.user.id!==s.uid||read()?.id!==id)return false;
 const data={test_id:id,phase,app,error_code:error};
 let r=await client.from(TABLE).insert({user_id:s.uid,...data});
 if(r.error?.code==='23505')r=await client.from(TABLE).update(data).eq('user_id',s.uid);
 if(r.error)throw Error('Status check-in unavailable. Local diagnostics are unaffected.');
 return true;
}
function send(phase,app='diagnostics',error=null,id=read()?.id){
 const task=chain.catch(()=>{}).then(()=>write(phase,app,error,id));chain=task.catch(()=>{});return task;
}
function renewId(id){const s=read();if(s){remember({...s,id,until:Date.now()+MAX});return true}return false}
function end(){try{localStorage.removeItem(KEY)}catch{}}
window.BLACKCELL_DIAG_STATUS={checkin,send,read,renewId,end};
export {checkin,send,read,renewId,end};
