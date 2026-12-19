/* VOSTEK 3.0 command center. Live V1 tools and explicitly staged V3 pages.
 * Never simulate server metrics, bypass owner auth or invoke undeployed services.
 */
export const VOSTEK_STAGES=[
 {id:'stage1',title:'Visual Intelligence',summary:'Inspect archived uniform media and review evidence before classification.',panels:[
 ['Secure intake','Inspect private intake; original media remains unchanged.','scanner','V1 intake'],
 ['Multi-uniform detection','Independent visible ensemble proposals.','annotation','Manual V1 only'],
 ['Garment details','Review clothing, headwear and garment pattern details.','compare','V1 crop comparison'],
 ['Segmentation & attention','Reviewed instance masks and model attention are separate.','','Not connected'],
 ['Vector matching','Compare verified garment references.','compare','V1 similarity'],
 ['Final review','Inspect suggestions and explicitly approve archive changes.','review','V1 review']]},
 {id:'stage2',title:'Offline Neural Training',summary:'Build the verified dataset before training; V2 neural operations remain offline.',panels:[
 ['Bounding box input','Start with reviewed original-linked uniform references.','annotation','V1 crops only'],
 ['GrabCut initialization','Generate provisional garment masks, requiring correction.','','Not connected'],
 ['Pixel segmentation','Review masks independently for each uniform.','','Not connected'],
 ['Augmentation','Outfit-relative crops and split-safe transformations.','','Offline research'],
 ['Multi-task training','Existing V1 training is separate from future neural training.','training','V1 manual training'],
 ['Checkpoint & SHA-256','Candidate integrity, dataset revision and lineage.','vault','Registry pending']]},
 {id:'stage3',title:'Golden Benchmark',summary:'Require independent evidence before any production model promotion.',panels:[
 ['Locked benchmark','Target 100 independent positive photos and separate negatives.','datasets','Not established'],
 ['Ground truth','Compare predicted boxes against verified annotations.','','Not connected'],
 ['Classification audit','Measure per-class accuracy, coverage and abstentions.','coverage','V1 reference coverage'],
 ['Hard negatives','Measure false positives on civilian clothing and workwear.','','Not measured'],
 ['Regression / shadow','Compare compatible tasks and real host resource costs.','','Not connected'],
 ['Promotion gate','Owner approval, integrity checks and rollback.','guardian','Not available']]},
 {id:'stage4',title:'Model-Assisted Annotation',summary:'Human-reviewed suggestions expand the dataset without silently learning from errors.',panels:[
 ['Media intake','Browse the private intake queue.','scanner','V1 intake'],
 ['Model inference','Future validated V2 outfit predictions; V1 crop comparison available.','compare','V1 similarity'],
 ['Annotation drafts','Prepare reviewed references manually.','annotation','V1 manual'],
 ['Rapid review','Review existing scanner suggestions.','review','V1 review'],
 ['Dataset expansion','Browse verified server reference records.','library','V1 library'],
 ['Candidate retraining','Only after verified data and benchmark readiness.','training','V1 manual only']]},
 {id:'stage5',title:'Global Production & Expansion',summary:'Private archival uniform recognition, controlled releases and global reference coverage.',panels:[
 ['Production isolation','V1 stays active; V2 service needs resource isolation.','operations','V2 not deployed'],
 ['Archived video review','Future sampled clothing analysis for authorized recordings.','','Not connected'],
 ['Review artifacts','Keep authorized garment evidence and provenance.','evidence','Not connected'],
 ['Global reference index','Inspect actual current reference coverage.','coverage','V1 coverage'],
 ['Scheduled candidate training','Run only with sufficient verified data and approval.','','Not scheduled'],
 ['Global readiness','Inspect coverage; real telemetry and rollback still required.','guardian','Not connected']]},
 {"id":"stage6","title":"Multi-Angle Validation","summary":"Evaluate garment classification on authorized, offline reference images from varied viewpoints without identifying or tracking individuals.","validation":"Use independent, source-disjoint views and report per-view accuracy, abstentions and reviewer agreement.","panels":[["Reference view intake","Register rights-cleared front, side, rear and detail photographs with source provenance.","","Proposed · not validated"],["Headwear & garment details","Review visible headwear, garment cuts and insignia as clothing attributes, not personal identity.","","Proposed · not validated"],["Partial visibility","Evaluate classification abstentions when garment details are obscured.","","Proposed · not validated"],["Mixed-uniform imagery","Allow independent garment annotations in a single archived image.","","Proposed · not validated"],["Viewpoint consistency","Compare classification results against independently verified garment labels.","","Proposed · not validated"],["Validation report","Record dataset revision, subgroup results and limitations after actual testing.","","Proposed · not validated"]],"roadmap":true},
 {"id":"stage7","title":"Global Multi-Branch Expansion","summary":"Expand the private uniform reference catalog across countries and services using sourced, reviewed examples.","validation":"Require verified references and separate benchmark results for every added class; report confusion between shared patterns.","panels":[["Army reference catalog","Document sourced field and service uniform patterns and historical variants.","","Proposed · not validated"],["Navy reference catalog","Document maritime workwear and service uniforms.","","Proposed · not validated"],["Air force reference catalog","Document aviation uniforms and occupational protective clothing.","","Proposed · not validated"],["International reference coverage","Distinguish shared camouflage patterns and country-specific garment characteristics.","","Proposed · not validated"],["Law enforcement references","Catalog authorized historical and public uniform examples without identifying wearers.","","Proposed · not validated"],["Medical & rescue references","Catalog uniforms and visible protective clothing used by medical and emergency services.","","Proposed · not validated"]],"roadmap":true},
 {"id":"stage8","title":"Environmental Recognition","summary":"Evaluate archival garment recognition on authorized still images with varied illumination and weather. Unsupported sensor modes remain out of scope.","validation":"Measure classification and abstention by image condition on offline reference datasets; disclose missing evidence.","panels":[["Low-light references","Assess ordinary archived images with reduced visible illumination.","","Proposed · not validated"],["Image quality review","Flag insufficient color, detail and exposure rather than guessing a uniform class.","","Proposed · not validated"],["Winter clothing","Review verified cold-weather and snow camouflage garment references.","","Proposed · not validated"],["Obscured reference images","Mark insufficient visible garment evidence for manual review.","","Proposed · not validated"],["Weather variation","Evaluate clothing reference photographs across rain, glare and other non-operational conditions.","","Proposed · not validated"],["Resource benchmark","Measure actual CPU and memory usage on offline archive workloads before any deployment.","","Proposed · not validated"]],"roadmap":true},
 {"id":"stage9","title":"Enterprise Infrastructure","summary":"Plan reliable private archive processing, administrative notifications and auditable evidence preservation.","validation":"Verify access controls, retry behavior, archive integrity and resource limits in an isolated test environment.","panels":[["Administrative notifications","Report completed archive jobs, failed imports and review requests to authorized administrators.","","Proposed · not validated"],["Source metadata","Keep publication dates, historical context and provenance on archived records.","","Proposed · not validated"],["Processing capacity","Evaluate bounded queues and isolated workers for non-live archive processing.","","Proposed · not validated"],["Review safeguards","Require human approval for uncertain or conflicting garment classifications.","","Proposed · not validated"],["Evidence retention","Plan encrypted versioned records, integrity hashes and authorized recovery.","","Proposed · not validated"],["Infrastructure validation","Document measured availability, failures and restoration results.","","Proposed · not validated"]],"roadmap":true},
 {"id":"stage10","title":"Mobile & Enterprise Operations","summary":"Extend the private archive and administrative review experience across approved devices and organizational collections.","validation":"Validate desktop, tablet and mobile workflows, accessibility, permissions and offline draft recovery with authorized test accounts.","panels":[["Mobile archive access","Browse and review already archived uniform references from approved devices.","","Proposed · not validated"],["Archive review workspace","Compare stored images and reference records in a multi-panel review interface.","","Proposed · not validated"],["Garment inventory audit","Review cataloged clothing and equipment inventory records, not personnel surveillance.","","Proposed · not validated"],["Device compatibility","Validate responsive layouts and secure upload behavior on supported devices.","","Proposed · not validated"],["Cross-agency collections","Maintain separate classifications and provenance for mixed-service archival imagery.","","Proposed · not validated"],["Enterprise acceptance","Record actual user acceptance, permissions and accessibility test results.","","Proposed · not validated"]],"roadmap":true},
 {"id":"stage11","title":"Advanced Training Simulation","summary":"Research synthetic garment references and offline evaluation without operational tracking, identity matching or movement prediction.","validation":"Separate synthetic training data from real held-out validation data; record provenance, limitations and reviewer approval.","panels":[["Synthetic garment references","Generate illustrative clothing samples for research, clearly labeled synthetic.","","Proposed · not validated"],["Material & texture variation","Represent garment fabric, color and pattern changes without identifying individuals.","","Proposed · not validated"],["Controlled image variation","Evaluate offline transformations of authorized reference imagery.","","Proposed · not validated"],["Dataset lineage","Version source rights, synthetic inputs and dataset revisions.","","Proposed · not validated"],["Garment-only comparison","Compare non-identifying visible clothing attributes against verified references.","","Proposed · not validated"],["Independent evaluation","Measure generalization using real held-out examples and record failures.","","Proposed · not validated"]],"roadmap":true},
 {"id":"stage12","title":"Security & Fault Tolerance","summary":"Plan private archive confidentiality, offline resilience, backup verification and recovery. No advanced cryptographic or redundant infrastructure is claimed deployed.","validation":"Require documented backup restoration, least-privilege access, encryption verification and failover tests before approval.","panels":[["Private access & encryption","Review existing authenticated access, encryption at rest and in transit, and key management.","","Proposed · not validated"],["Offline draft resilience","Preserve authorized review drafts safely and reconcile with server records after reconnecting.","","Proposed · not validated"],["Backup & recovery","Evaluate independent encrypted backups and restoration to isolated storage.","","Proposed · not validated"],["Data integrity","Verify file hashes, version history and record consistency without deleting originals.","","Proposed · not validated"],["Recovery safeguards","Plan rollback procedures, resource isolation and failure reporting.","","Proposed · not validated"],["Security acceptance","Require documented evidence and explicit owner approval before production changes.","","Proposed · not validated"]],"roadmap":true},
 {"id":"stage13","title":"Global Inter-Agency Knowledge","summary":"Expand sourced historical and archival reference coverage for multinational uniformed services without live operational monitoring.","validation":"Verify organization metadata, source rights, shared-uniform ambiguity and archive retention before approving any reference expansion.","panels":[["Multinational uniform references","Catalog sourced uniform examples from multiple countries and international organizations.","","Proposed · not validated"],["Search & rescue references","Document rescue clothing, protective equipment and historical service categories.","","Proposed · not validated"],["Maritime service references","Catalog coast guard and maritime workwear using authorized static imagery.","","Proposed · not validated"],["Border service reference catalog","Maintain historical uniform and organization records without monitoring people or checkpoints.","","Proposed · not validated"],["Peacekeeping references","Document sourced peacekeeping uniforms and visible organizational markings.","","Proposed · not validated"],["Architecture review","Review all roadmap stages against documented evidence, unresolved limitations and owner approval.","","Proposed · not validated"]],"roadmap":true},
 {"id":"stage14","title":"Military Uniform Classification & False-Positive Prevention","summary":"Improve archival garment taxonomy and distinguish visually similar civilian clothing using authorized static reference images. Clothing does not establish a person's identity, military membership or authorization.","validation":"Use independent rights-cleared garment references and civilian hard negatives. Report per-class confusion, false-positive rates, abstentions and reviewer agreement; do not infer affiliation or authenticity from appearance.","panels":[["Global camouflage references","Catalog sourced military-style camouflage and fatigue garments, including historical variants.","","Proposed · not validated"],["Service dress & ceremonial uniforms","Review sourced formal garments, headwear and visible decorative details.","","Proposed · not validated"],["Flight suits & naval coveralls","Catalog aviation and maritime workwear garment types, including civilian lookalikes.","","Proposed · not validated"],["Civilian clothing differentiation","Include commercial camouflage, hunting clothing and airsoft replicas as hard negatives in offline garment-class evaluations.","","Proposed · not validated"],["Insignia & reference integrity","Record visible insignia as garment attributes and review source provenance, duplicates and image alterations. Appearance alone cannot authenticate a wearer.","","Proposed · not validated"],["Taxonomy validation","Evaluate garment-category confusion, unknown classes and ambiguous shared patterns; require human review of unresolved labels.","","Proposed · not validated"]],"roadmap":true},
 {"id":"stage15","title":"Global Taxonomy Certification & Production Approval","summary":"Define evidence-based release approval for the private archival uniform classifier. Certification and model promotion remain pending independent verification.","validation":"Require versioned independent evaluation reports, documented fairness limitations, measured host performance, signed artifact verification, authorized owner approval and a tested rollback. No accuracy or latency guarantee is claimed.","panels":[["Environmental stress audit","Evaluate authorized offline garment reference images across varied weather, exposure and image quality.","","Proposed · not validated"],["Fairness & lighting evaluation","Review garment classification consistency across representative consented evaluation samples and lighting conditions; avoid inferring sensitive personal attributes.","","Proposed · not validated"],["Model artifact integrity","Plan signed model manifests, verified checksums and protected key management before release.","","Proposed · not validated"],["Performance benchmarking","Measure actual offline archive-processing latency, throughput and CPU or memory usage on the intended host.","","Proposed · not validated"],["Global taxonomy registry","Review versioned country, organization, garment and historical classification records with provenance and ambiguity handling.","","Proposed · not validated"],["Production approval & rollback","Require independent evidence, explicit owner sign-off, retained previous artifacts and verified recovery before promotion.","","Proposed · not validated"]],"roadmap":true}
];
// Public reference artwork only; no private knowledge data is sent with these image requests.
export const US_KNOWLEDGE_BRANCH_FLAGS=Object.freeze({"U.S. Army":["https://upload.wikimedia.org/wikipedia/commons/e/e6/Flag_of_the_United_States_Army.svg","Flag_of_the_United_States_Army.svg"],"U.S. Marine Corps":["https://upload.wikimedia.org/wikipedia/commons/1/13/Flag_of_the_United_States_Marine_Corps.svg","Flag_of_the_United_States_Marine_Corps.svg"],"U.S. Navy":["https://upload.wikimedia.org/wikipedia/commons/e/e9/Flag_of_the_United_States_Navy.svg","Flag_of_the_United_States_Navy.svg"],"U.S. Air Force":["https://upload.wikimedia.org/wikipedia/commons/1/1f/Flag_of_the_United_States_Air_Force.svg","Flag_of_the_United_States_Air_Force.svg"],"U.S. Space Force":["https://upload.wikimedia.org/wikipedia/commons/3/39/Flag_of_the_United_States_Space_Force.svg","Flag_of_the_United_States_Space_Force.svg"],"U.S. Coast Guard":["https://upload.wikimedia.org/wikipedia/commons/f/f8/Flag_of_the_United_States_Coast_Guard.svg","Flag_of_the_United_States_Coast_Guard.svg"]});
export function knowledgeBranchFlag(country,branch){
 if(!['united states','united states of america','us','usa','u.s.','u.s.a.'].includes(String(country).trim().toLowerCase()))return null;
 const clean=value=>String(value).toLowerCase().replace(/\./g,'').replace(/^(united states|us)\s+/,'').trim();
 const key=Object.keys(US_KNOWLEDGE_BRANCH_FLAGS).find(b=>clean(b)===clean(branch));
 return key?{name:key,url:US_KNOWLEDGE_BRANCH_FLAGS[key][0],source:'https://commons.wikimedia.org/wiki/File:'+US_KNOWLEDGE_BRANCH_FLAGS[key][1]}:null;
}
export const KNOWLEDGE_PHOTO_KINDS=['Camouflage only','Complete uniform','Partial uniform'];
export function normalizeKnowledgePhotos(raw){
 const out=[],seen=new Set();
 for(const r of Array.isArray(raw)?raw:[]){
  if(!r||!(/^[a-f0-9]{64}$/.test(r.hash||''))||seen.has(r.hash)||!KNOWLEDGE_PHOTO_KINDS.includes(r.kind))continue;
  seen.add(r.hash);out.push({hash:r.hash,name:String(r.name||'Photo').slice(0,180),kind:r.kind,rights:r.rights===true});
  if(out.length>=60)break;
 }
 return out;
}
export function normalizeKnowledgeDraft(raw){
 const fields=['country','branch','uniform','pattern','era','source','notes','aliases','lifecycle'];
 const r=Object.fromEntries(fields.map(k=>[k,String(raw?.[k]||'').trim().slice(0,k==='notes'?1000:350)]));
 if(!r.country||!r.branch||!r.uniform)return null;
 if(r.source)try{const u=new URL(r.source);if(u.protocol!=='https:'||u.username||u.password)return null}catch{return null}
 r.lifecycle=['Current','Historical','Transitional','Unknown'].includes(r.lifecycle)?r.lifecycle:'Unknown';
 r.photos=normalizeKnowledgePhotos(raw?.photos);
 r.sharedBranches=normalizeSharedBranches(raw?.sharedBranches,r.branch);
 return r;
}
export function normalizeSharedBranches(raw,primary){
 const result=[],seen=new Set([primary]);
 for(const item of Array.isArray(raw)?raw:[]){
  const branch=String(item?.branch||'').trim().slice(0,350);if(!branch||seen.has(branch))continue;
  const source=String(item.source||'').trim().slice(0,350);
  if(source)try{const u=new URL(source);if(u.protocol!=='https:'||u.username||u.password)continue}catch{continue}
  seen.add(branch);result.push({branch,era:String(item.era||'').trim().slice(0,350),lifecycle:['Current','Historical','Transitional','Unknown'].includes(item.lifecycle)?item.lifecycle:'Unknown',source});
  if(result.length>=30)break;
 }
 return result;
}
export function knowledgeBranch(record,branch){
 return record.branch===branch?record:(record.sharedBranches||[]).find(x=>x.branch===branch)||null;
}
export function knowledgeGroups(records,country,branch,query='',status='All'){
 const q=String(query).trim().toLowerCase(),groups=new Map();
 records.forEach((r,index)=>{
  const usage=knowledgeBranch(r,branch);if(r.country!==country||!usage||(status!=='All'&&usage.lifecycle!==status))return;
  if(q&&!['uniform','pattern','aliases','era','notes'].some(k=>String(r[k]||'').toLowerCase().includes(q)))return;
  const key=r.uniform.trim().toLowerCase();
  if(!groups.has(key))groups.set(key,{title:r.uniform,records:[]});
  groups.get(key).records.push({record:r,index});
 });
 return [...groups.values()].sort((a,b)=>a.title.localeCompare(b.title));
}
export function normalizeVisualV2Report(r){
 if(!r||r.framework!=="vostek-visual-v2-evaluation-0.1"||r.scope!=="synthetic-textile-swatches"||!["fixture-only","dinov2-small-cpu"].includes(r.engine))return null;
 if(typeof r.run_id!=="string"||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(r.run_id)||typeof r.artifact_sha256!=="string"||!/^[a-f0-9]{64}$/.test(r.artifact_sha256)||typeof r.input_sha256!=="string"||!/^[a-f0-9]{64}$/.test(r.input_sha256)||typeof r.recorded_at!=="string"||r.recorded_at.length>60||!Number.isFinite(Date.parse(r.recorded_at)))return null;
 const n=r.queries,a=r.hits_at_1,b=r.hits_at_5,m=r.mean_reciprocal_rank;
 if(!Number.isInteger(n)||n<1||n>2000||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<a||b>n||typeof m!=="number"||!Number.isFinite(m)||m<0||m>1)return null;
 return {kind:"visual-v2-report",framework:r.framework,scope:r.scope,engine:r.engine,run_id:r.run_id.toLowerCase(),artifact_sha256:r.artifact_sha256,input_sha256:r.input_sha256,recorded_at:new Date(r.recorded_at).toISOString(),queries:n,hits_at_1:a,hits_at_5:b,hit_rate_at_1:a/n,hit_rate_at_5:b/n,mean_reciprocal_rank:m,provenance:"owner-imported report; not independently verified"};
}
const SECTIONS=[
 ['overview','Command Center','OVERVIEW','◈',null,null,'One workspace for archival intelligence, knowledge and model operations.'],
 ...VOSTEK_STAGES.map((s,i)=>[s.id,String(i+1).padStart(2,'0')+' · '+s.title,i<5?'FOUNDATION · 01–05':i<13?'EXPANSION · 06–13':'CERTIFICATION · 14–15',String(i+1).padStart(2,'0'),null,null,s.summary]),
 ['knowledge','Knowledge Core','KNOWLEDGE & DATA','▤',null,null,'Versioned historical taxonomy, sourced claims and disputed records.'],
 ['acquire','Reference Acquisition','KNOWLEDGE & DATA','↓',null,null,'Authorized source discovery, rights review and duplicate screening.'],
 ['annotation','Annotation Studio','KNOWLEDGE & DATA','▧','training','reference','Prepare and approve uniform crops using the existing private training service.'],
 ['coverage','Global Coverage','KNOWLEDGE & DATA','◎','training','coverage','Inspect actual server reference coverage by country and service.'],
 ['datasets','Dataset Manager','KNOWLEDGE & DATA','▦',null,null,'Four source-disjoint partitions and a locked Golden Benchmark.'],
 ['executive','Gunner Executive Intelligence','INTELLIGENCE','◈',null,null,'Self-hosted Gunner: private briefing, personal chat, learning, memory review and development journal.'],
 ['daily','Daily Intelligence Report','INTELLIGENCE','▤',null,null,'Server-generated daily quota, operational assessment and archived reports.'],
 ['scanner','Intelligence Scanner','INTELLIGENCE','⌗','scanner','all','Review the private archive intake queue and approve classification suggestions.'],
 ['review','Review Center','INTELLIGENCE','✓','scanner','review','Review uncertain intake classifications; archive moves require approval.'],
 ['compare','Reference Comparison','INTELLIGENCE','◇','training','compare','Compare a reviewed garment crop with the existing V1 server classifier.'],
 ['library','Reference Library','INTELLIGENCE','▣','training','library','Browse verified references stored on the private server.'],
 ['evidence','Evidence Center','INTELLIGENCE','≡',null,null,'Sourced evidence, calibrated candidate sets and historical compatibility.'],
 ['training','AI Training & Validation','MODEL OPERATIONS','◉','training','validation','Train and validate the existing V1 centroid model; V2 neural training is not connected.'],
 ['visualv2','Visual V2 Evaluation Lab','MODEL OPERATIONS','◫',null,null,'Review and retain isolated synthetic textile benchmark reports.'],
 ['benchmark','Golden Benchmark','MODEL OPERATIONS','▥',null,null,'Independent evaluation, calibration and subgroup regression gates.'],
 ['vault','Model Vault','MODEL OPERATIONS','▰',null,null,'Candidate lineage, artifact integrity and approved recovery.'],
 ['operations','Server Operations','MODEL OPERATIONS','⌁',null,null,'Resource readiness, job supervision and isolated stability evaluation.'],
 ['guardian','Guardian & Recovery','MODEL OPERATIONS','◈',null,null,'Release approval, resource safeguards and tested rollback.']
];

const GUNNER_CHAT_CSS=` /* Uniform Dominion // private Gunner communications. Scoped presentation only. */
 .gunner-chat{--gc-void:var(--bg-void,#090b0d);--gc-panel:var(--bg-panel,#121416);--gc-card:var(--bg-card,#161920);--gc-edge:var(--border-subtle,rgba(255,255,255,.08));--gc-edge-strong:var(--border-strong,rgba(255,255,255,.16));--gc-red:var(--crimson,#bd1829);--gc-bright:var(--crimson-bright,#e42738);--gc-text:var(--text-main,#f0f0f0);--gc-muted:var(--text-muted,#a5a7aa);--gc-display:var(--ud-display,Arial,sans-serif);--gc-mono:var(--ud-mono,ui-monospace,monospace);display:flex;flex-direction:column;min-height:300px;height:clamp(340px,60dvh,760px);border:1px solid var(--gc-edge-strong);border-radius:4px;background:var(--gc-void);color:var(--gc-text);overflow:hidden;box-sizing:border-box}
 .gunner-chat-head{display:flex;align-items:center;gap:12px;padding:14px 16px;background:var(--gc-panel);border-bottom:1px solid var(--gc-edge-strong);border-top:2px solid var(--gc-red);flex:none}
 .gunner-chat-avatar{display:grid;place-items:center;width:40px;height:40px;flex:none;border-radius:4px;background:#1e1216;border:1px solid var(--gc-red);color:var(--gc-bright);font:800 16px var(--gc-display);letter-spacing:.08em}
 .gunner-chat-identity{flex:1;min-width:0}.gunner-chat-identity strong{display:block;color:var(--gc-text);font:750 15px var(--gc-display);text-transform:uppercase;letter-spacing:.08em}.gunner-chat-identity small{display:block;color:var(--gc-muted);font:10px var(--gc-mono);margin-top:5px;overflow-wrap:anywhere}
 .gunner-chat-log{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:20px;display:flex;flex-direction:column;gap:20px}
 .gunner-chat-log{display:block;scroll-behavior:auto!important;overflow-anchor:auto}
 .gunner-chat-log[data-follow="1"]{overflow-anchor:none}
 .gunner-chat-stream,.gunner-chat-pair{display:flex;flex-direction:column;gap:14px;min-width:0}
 .gunner-chat-pair{flex:none}
 .gunner-chat-history{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:none;padding:6px 12px;border-bottom:1px solid var(--gc-edge);background:var(--gc-panel)}
 .gunner-chat-history .vostek-action{min-height:28px;font-size:10px;padding:4px 8px}
 .gunner-chat-history small{flex:1;min-width:90px;font-size:10px;color:var(--gc-muted)}
 .gunner-chat-turn{display:flex;flex:none;flex-direction:column;gap:6px;align-items:flex-start;max-width:min(88%,900px);align-self:flex-start}.gunner-chat-turn.owner{align-items:flex-end;align-self:flex-end}
 .gunner-chat-name{font:700 10px var(--gc-mono);letter-spacing:.1em;text-transform:uppercase;color:var(--gc-muted)}.gunner-chat-turn.owner .gunner-chat-name{color:#f38b91}
 .gunner-chat-bubble{padding:12px 15px;background:var(--gc-panel);border:1px solid var(--gc-edge-strong);border-left:2px solid #555b64;color:var(--gc-text);border-radius:4px;overflow-wrap:anywhere;min-width:0;max-width:100%;box-sizing:border-box}
 .gunner-chat-turn.owner .gunner-chat-bubble{background:#211215;border:1px solid #683039;border-right:2px solid var(--gc-red);border-radius:4px}
 .gunner-chat-bubble p{color:inherit!important;margin:0!important;font-size:14px}.gunner-chat-meta{font:10px/1.4 var(--gc-mono);color:var(--gc-muted);overflow-wrap:anywhere}
 .gunner-chat-image-card{display:grid;gap:8px;margin-top:14px;padding:10px;background:#090b0d;border:1px solid #343940;border-radius:6px;max-width:560px;width:100%;box-sizing:border-box}.gunner-chat-image-frame{display:block;width:100%;padding:0!important;border:0!important;background:#090b0d!important;cursor:zoom-in}.gunner-chat-image-frame img{display:block;width:100%;height:auto;max-height:440px;object-fit:contain;border-radius:4px}.gunner-chat-image-card small{color:var(--gc-muted);font-size:11px;line-height:1.5}.gunner-chat-image-card a{color:#f1a5ad;text-decoration:underline;font-size:12px}.gunner-chat-image-viewer{position:fixed!important;inset:0!important;margin:auto!important;width:min(96vw,1100px)!important;height:auto!important;max-height:95dvh!important;background:#090b0d!important;color:#eee!important;border:1px solid #555!important;padding:12px!important;box-sizing:border-box;overflow:auto}.gunner-chat-image-viewer::backdrop{background:#000d}.gunner-chat-image-viewer img{display:block;width:100%;max-height:78dvh;object-fit:contain}.gunner-chat-image-viewer button{display:block;margin:0 0 10px auto}
 .gunner-chat-live .gunner-chat-bubble{border-left-color:var(--gc-bright)}.gunner-chat-live-caret{display:inline-block;color:var(--gc-bright);animation:gunnerLiveBlink 1s steps(2,start) infinite}@keyframes gunnerLiveBlink{to{opacity:0}}@media(prefers-reduced-motion:reduce){.gunner-chat-live-caret{animation:none}}
 .gunner-chat-empty{margin:auto;text-align:center;max-width:400px;padding:12px;color:var(--gc-muted)}.gunner-chat-empty strong{font:700 15px var(--gc-display);text-transform:uppercase;letter-spacing:.09em;color:var(--gc-text)}.gunner-chat-empty p{margin-top:8px!important}
 .gunner-chat-compose{flex:none;padding:12px 14px max(12px,env(safe-area-inset-bottom));background:var(--gc-panel);border-top:1px solid var(--gc-edge-strong)}
 .gunner-chat-inputrow{display:flex;gap:10px;align-items:flex-end}.gunner-chat-compose textarea{flex:1;min-width:0;width:100%;box-sizing:border-box;resize:none;min-height:48px;max-height:120px;padding:12px!important;border-radius:4px!important;border:1px solid var(--gc-edge-strong)!important;background:var(--gc-void)!important;color:var(--gc-text)!important;font:inherit!important;font-size:16px!important;line-height:1.45}.gunner-chat-compose textarea:focus{outline:1px solid var(--gc-bright);outline-offset:1px}
 .gunner-chat .vostek-action{background:var(--gc-card);border:1px solid var(--gc-edge-strong);border-radius:4px;color:var(--gc-text);font:700 11px var(--gc-display);letter-spacing:.07em;text-transform:uppercase;min-height:36px}
 .gunner-chat .vostek-action.primary{height:44px;min-width:76px;flex:none;background:linear-gradient(180deg,#b92b2b,#8f1d1d);border-color:var(--gc-bright);color:#fff;box-shadow:none}.gunner-chat .vostek-action:not(:disabled):hover{border-color:var(--gc-bright)}.gunner-chat .vostek-action:focus-visible{outline:2px solid var(--gc-bright);outline-offset:2px}.gunner-chat .vostek-action:disabled{opacity:.45;cursor:not-allowed}
 .gunner-chat .gunner-chat-dictate{flex:none;min-width:40px;height:44px;padding:8px;font-size:17px}.gunner-chat .gunner-chat-dictate[aria-pressed=true]{background:#421b25;border-color:var(--gc-bright);color:#fff}.gunner-chat-voice-status{display:block;color:var(--gc-muted);font-size:11px;line-height:1.4;margin-top:4px}.gunner-chat-voice-status:empty{display:none}
 .gunner-chat-options{display:flex;flex-wrap:wrap;align-items:center;gap:10px;justify-content:space-between;margin-top:9px;color:var(--gc-muted);font-size:11px}.gunner-chat-options label{display:flex!important;align-items:center;gap:8px}.gunner-chat-options small{font:10px var(--gc-mono)}.gunner-chat-options input[type=checkbox]{width:16px!important;height:16px!important;min-width:16px!important;margin:0!important;flex:none;accent-color:var(--gc-red)}
 .gunner-telemetry{margin:0;padding:12px 14px;white-space:pre-wrap;overflow-wrap:anywhere;color:#dce0e7;background:#090b0e;border:1px solid #ffffff12;border-left:2px solid #dc3449;border-radius:6px;box-shadow:inset 0 2px 6px #0007;font:12px/1.55 ui-monospace,Consolas,monospace;user-select:text}
 .gunner-chat-bubble>*+.gunner-telemetry{margin-top:10px}
 .gunner-chat-options label{cursor:pointer;min-height:24px}
 .gunner-chat-options input[role=switch][type=checkbox]{appearance:none;cursor:pointer;position:relative;width:30px!important;height:16px!important;border-radius:20px;background:#343840;border:1px solid #ffffff30;box-sizing:border-box;padding:0}
 .gunner-chat-options input[role=switch]:before{content:'';position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#e7e9ee}
 .gunner-chat-options input[role=switch]:checked{background:#ad2436;border-color:#ef5768}
 .gunner-chat-options input[role=switch]:checked:before{transform:translateX(14px);background:white}
 .gunner-chat-options input:focus-visible{outline:2px solid #fff;outline-offset:3px}
 .gc-desk{display:flex;width:100%;height:100%;min-width:0;min-height:0;position:relative}
 .gc-desk>.gunner-chat{min-width:0;flex:1}
 .gc-drawer{box-sizing:border-box;flex:0 0 208px;width:208px;padding:16px 12px;overflow:auto;scrollbar-width:thin;background:#0b0d11ed;border-right:1px solid #ffffff19;color:#bfc1ca}
 .gc-drawer[hidden]{display:none!important}
 .gc-drawer small{display:block;margin:24px 4px 12px;color:#999faa;font:10px ui-monospace,monospace;letter-spacing:.08em}
 .gc-drawer button.vostek-action{display:block;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;width:100%;margin:0 0 7px;padding:10px;color:#e9ebef;background:#181b20;border:1px solid #ffffff14;border-radius:7px;text-align:left;font:12px system-ui;cursor:pointer}
 .gc-drawer button:hover{border-color:#bd4456}
 .gc-drawer button[aria-current=true]{background:linear-gradient(110deg,#37191e,#19191e);box-shadow:inset 3px 0 #d53b4e}
 .gc-drawer nav>div{display:flex;align-items:center;gap:2px;border-left:3px solid transparent;background:#14171d;margin-bottom:6px;border-radius:7px}
 .gc-drawer nav>div:has([aria-current=true]){background:#0c0e12;border-color:#dc2626}
 .gc-drawer nav>div button.vostek-action{min-width:0;flex:1;margin:0;border:0;background:transparent;box-shadow:none;padding:9px 5px}
 .gc-drawer nav>div button:last-child{flex:0 0 28px;text-align:center;color:#ed9ca5}
 .gc-drawer small+small{margin:12px 4px 9px;font-size:10px;letter-spacing:.06em}
 @media(hover:hover){.gc-drawer nav>div:not(:hover):not(:focus-within) button:last-child{opacity:0}}
 .gc-meter{flex:0 1 auto;max-width:34%;line-height:1.35;white-space:normal;overflow-wrap:anywhere;color:#edb4ac;background:linear-gradient(var(--signal,#555),var(--signal,#555)) left bottom/var(--fill,0%) 2px no-repeat #090b0ec9;padding:7px;border-radius:6px;border:1px solid #ffffff1a;font:10px/1.35 ui-monospace,monospace}
 @media(min-width:1320px){dialog.ud-gunner-dialog{width:min(1080px,calc(100vw - 570px))!important}}
 @media(max-width:949px){.gc-drawer{position:absolute;inset:58px auto 0 0;z-index:10;box-shadow:12px 6px 32px #0009}}
 @media(max-width:670px){.gc-desk .gunner-chat-head{flex-wrap:wrap}.gc-meter{order:10;max-width:95%;padding:3px}.gc-desk .gunner-chat-avatar{display:none}}
 .gc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:12px 0}
 .gc-grid section{min-width:0;padding:13px;background:#090b0e;border:1px solid #ffffff1c;border-radius:8px;box-shadow:inset 0 2px 6px #0006;overflow-wrap:anywhere}
 .gc-tag{display:block;color:#eef0f3;text-transform:uppercase;letter-spacing:.06em;font:600 11px/1.4 ui-monospace,monospace;margin-bottom:9px}
 .gc-tag span,.gc-tag:before,.gc-tag:after{color:#ed6272}
 .gc-tag:before{content:'[ '}.gc-tag:after{content:' ]'}
 .gc-grid section p{font-size:13px;line-height:1.5!important}
 .gc-commands{display:flex;gap:7px;overflow-x:auto;padding:3px 0 9px;scrollbar-width:thin}
 .gunner-chat .gc-commands button.vostek-action{white-space:nowrap;flex:none;padding:5px 9px;font:600 10px ui-monospace,monospace;text-transform:uppercase;background:#191c22;border:1px solid #ffffff1c;border-radius:12px;color:#d4d8df;min-height:26px}
 .gunner-chat .gc-commands button:hover:not(:disabled),.gunner-chat .gc-tools button:hover{color:#ff8794;border-color:#9a3949}
 .gunner-chat .gunner-chat-inputrow{gap:0;align-items:stretch}
 .gunner-chat .gunner-chat-inputrow>:is(textarea,button){height:46px!important;min-height:46px!important;max-height:46px!important;box-sizing:border-box;margin:0!important;border-radius:0!important}
 .gunner-chat .gunner-chat-inputrow textarea{border-radius:8px 0 0 8px!important;resize:none;line-height:20px;padding:12px}
 .gunner-chat .gunner-chat-inputrow button:last-child{border-radius:0 8px 8px 0!important}
 .gunner-chat :is(.gunner-chat-log,.gc-commands,textarea,pre){scrollbar-width:thin;scrollbar-color:#71333e #101216}
 .gunner-chat-log::-webkit-scrollbar{width:5px}.gunner-chat-log::-webkit-scrollbar-thumb{background:#71333e;border-radius:5px}
 .gunner-chat-compose>.gunner-telemetry{max-height:16vh;overflow:auto}
 .gunner-chat-meta{display:flex;align-items:center;flex-wrap:wrap;gap:7px}
 .gc-tools{display:inline-flex;gap:3px;transition:opacity .14s}.gc-tools button:hover svg{stroke:#ff7788}
 .gunner-chat .gc-tools button.vostek-action{padding:4px;display:grid;place-items:center;width:28px;height:28px;min-height:0;box-shadow:none;background:transparent;border:1px solid transparent;color:#bdc2cd}
 .gc-tools svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
 @media(hover:hover) and (pointer:fine){.gunner-chat-turn:not(:hover):not(:focus-within) .gc-tools{opacity:.56}}
 @media(max-width:600px){.gc-grid{grid-template-columns:1fr}.gunner-chat .gc-tools button.vostek-action{width:36px;height:36px}.gunner-chat-compose{padding:8px}}
 .gunner-chat-dots{display:inline-flex;gap:4px;align-items:center;margin-right:8px}.gunner-chat-dots i{width:6px;height:6px;border-radius:50%;background:var(--gc-bright);animation:gunnerThinking 1.2s infinite ease-in-out}.gunner-chat-dots i:nth-child(2){animation-delay:.15s}.gunner-chat-dots i:nth-child(3){animation-delay:.3s}@keyframes gunnerThinking{0%,80%,100%{opacity:.4;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}@media(prefers-reduced-motion:reduce){.gunner-chat-dots i{animation:none}}
 @media(max-width:850px){.gunner-chat{height:clamp(300px,56dvh,650px)}.gunner-chat-log{padding:12px;gap:12px}.gunner-chat-turn{max-width:94%}.gunner-chat-bubble{padding:10px 12px}.gunner-chat-head{padding:10px 12px}}
`;
function mountGunnerConversation({E,button,textBlock,workspace,status,journal,current,stop,schedule,onClose=null,draft=null}){
   const shell=E('section',null,'gunner-chat'),head=E('div',null,'gunner-chat-head'),identity=E('div',null,'gunner-chat-identity'),connection=E('small','Connecting…'),log=E('div',null,'gunner-chat-log'),composer=E('form',null,'gunner-chat-compose'),inputrow=E('div',null,'gunner-chat-inputrow'),question=E('textarea'),options=E('div',null,'gunner-chat-options'),remember=E('input'),label=E('label'),count=E('small','0 / 1000'),send=button('Send',()=>{},true),refresh=button('Refresh',()=>{forceBottom=true;void run(false)});
   identity.append(E('strong','Gunner Thompson'),connection);head.append(E('div','GT','gunner-chat-avatar'),identity,refresh);if(onClose){const close=button('×',onClose);close.classList.add('gunner-chat-close');close.setAttribute('aria-label','Close Gunner private chat');head.append(close)}
   log.setAttribute('role','log');log.setAttribute('aria-label','Private conversation with Gunner');log.setAttribute('aria-live','polite');log.dataset.follow='1';
   question.rows=2;question.maxLength=1000;question.inputMode='text';question.autocapitalize='sentences';question.spellcheck=true;question.setAttribute('autocorrect','on');question.setAttribute('enterkeyhint','enter');question.placeholder='Message Gunner…';question.setAttribute('aria-label','Message Gunner');remember.type='checkbox';remember.setAttribute('role','switch');label.append(remember,document.createTextNode('Propose memory for review'));options.append(label,count);send.classList.add('gunner-chat-send');send.type='submit';send.onclick=null;const dictate=button('🎙',()=>toggleDictation());dictate.classList.add('gunner-chat-dictate');dictate.title='Voice to text';dictate.setAttribute('aria-label','Start voice to text');dictate.setAttribute('aria-pressed','false');const voiceStatus=E('small',null,'gunner-chat-voice-status');voiceStatus.setAttribute('role','status');inputrow.append(question,dictate,send);composer.append(inputrow,options,voiceStatus);shell.append(head,log,composer);workspace.replaceChildren(shell);
   if(draft){question.value=draft.text||'';remember.checked=draft.remember===true}let sending=false,busy=false,ready=false,records=[],forceBottom=true,following=true,pageOffset=0,scrollFrame=0;
   const PAGE_SIZE=10,rendered=new Map(),stream=E('div',null,'gunner-chat-stream'),history=E('div',null,'gunner-chat-history'),historyLabel=E('small','Recent conversations'),older=button('Older',()=>changePage(1)),newer=button('Newer',()=>changePage(-1)),latest=button('Latest ↓',()=>{pageOffset=0;forceBottom=true;setFollowing(true);draw()});history.append(historyLabel,older,newer,latest);shell.insertBefore(history,log);log.append(stream);
   // Session groups only organize this view. The gateway owns all stored jobs.
   const admin=()=>current()&&journal.isAdmin?.()===true;
   const groups=draft?.groups||[{title:'',ids:new Set(),text:''}];
   let selected=draft?.selected||0;
   const desk=E('div',null,'gc-desk'),drawer=E('aside',null,'gc-drawer'),threads=E('nav'),meter=E('small','MODEL — · CTX —','gc-meter');
   const toggle=button('☰',()=>{drawer.hidden=!drawer.hidden;toggle.setAttribute('aria-expanded',String(!drawer.hidden))});
   toggle.setAttribute('aria-label','Toggle session threads');drawer.hidden=innerWidth<950;
   toggle.setAttribute('aria-expanded',String(!drawer.hidden));head.prepend(toggle);
   function selectThread(index){
    if(!current()||sending)return;
    stopDictation();groups[selected].text=question.value;groups[selected].remember=admin()&&remember.checked;
    selected=index;question.value=groups[index].text;remember.checked=admin()&&!!groups[index].remember;
    hiddenJobs.clear();clearView.textContent='Clear context';forceBottom=true;
    if(innerWidth<950&&!drawer.hidden)toggle.click();
    draw();controls();question.focus();
   }
   function showThreads(){
    threads.replaceChildren();
    groups.forEach((g,i)=>{
     const title=g.title||records.find(r=>r.mode==='chat'&&!groups.some(t=>t.ids.has(r.id)))?.question||'New thread';
     const row=E('div'),b=button(String(i+1).padStart(2,'0')+'. '+title,()=>selectThread(i));
     b.title=title;b.setAttribute('aria-current',String(selected===i));
     const rename=button('✎',()=>{
      if(!current())return;
      const next=window.prompt('Rename local thread',title)?.trim();
      if(next&&current()){g.title=next.slice(0,100);g.renamed=true;showThreads()}
     });
     rename.title='Rename thread';rename.setAttribute('aria-label','Rename thread '+(i+1));
     row.append(b,rename);threads.append(row);
    });
   }
   const addThread=button('+ New thread',()=>{
    if(!current()||sending)return;
    groups.push({title:'New thread',ids:new Set(),text:''});selectThread(groups.length-1);
   });
   drawer.append(addThread,E('small','SESSIONS // LOCAL'),E('small','RECENT CONVERSATIONS'),threads);
   desk.append(drawer,shell);workspace.replaceChildren(desk);showThreads();
   if(!admin()){label.remove();remember.checked=false}
   let snapshot=null;
   function paintMeter(){
    if(!admin())return;
    const s=snapshot||{},model=s.active_model??s.model;
    const recent=personalRecords(),last=recent.find(r=>typeof r.model==='string'&&r.model.trim())?.model;
    const name=typeof model==='string'&&model.trim()?model:last?last+' (last)':'Dolphin 3 · 8B (baseline)';
    const used=s.context_used??s.context?.used,limit=s.context_limit??s.context?.limit;
    const raw=s.context_percent??s.context?.percent??(Number.isFinite(used)&&Number.isFinite(limit)&&limit>0?100*used/limit:null);
    const live=Number.isFinite(raw)&&raw>=0&&raw<=100;
    const tokens=Math.ceil((recent.reduce((n,r)=>n+(r.question||'').length+(r.answer||'').length,0)+question.value.length)/4);
    const ref=Number.isFinite(limit)&&limit>0?limit:4096;
    const pct=live?raw:100*tokens/ref;
    const label=live?'CTX '+Math.round(pct)+'%':'THREAD ≈'+Math.round(pct)+'% of '+ref;
    meter.textContent='MODEL: '+name+' · '+label;
    meter.style.setProperty('--fill',Math.min(100,pct)+'%');
    meter.style.setProperty('--signal',pct>=85?'#ef4457':pct>=60?'#eead58':'#59bd9c');
    meter.title=meter.textContent+' · '+(live?'Server context at '+s.captured_at:'Estimated from loaded text at 4 characters per token. Reference only, actual engine context unknown.');
   }
   let pollTimer;
   async function updateMeter(){
    if(!current()||!desk.isConnected)return;
    if(!admin()){meter.remove();return}
    if(!document.hidden){
     try{
      const s=(await journal.localGunner('infrastructure_status')).status;
      if(!admin()||!desk.isConnected)return;
      const age=Date.now()-Date.parse(s?.captured_at);
      if(!(age>=-60000&&age<300000))throw Error();
      snapshot=s;
     }catch{snapshot=null}
     paintMeter();
    }
    if(current()&&desk.isConnected)pollTimer=setTimeout(updateMeter,30000);
   }
   if(admin()){identity.after(meter);void updateMeter()}
   function setFollowing(value){following=value;log.dataset.follow=value?'1':'0';latest.disabled=pageOffset===0&&following}
   function pinBottom(){if(!current()||!following||pageOffset!==0)return;log.scrollTop=log.scrollHeight;if(scrollFrame)cancelAnimationFrame(scrollFrame);scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;if(current()&&following&&pageOffset===0)log.scrollTop=log.scrollHeight})}
   log.addEventListener('scroll',()=>{if(!current())return;setFollowing(pageOffset===0&&log.scrollHeight-log.scrollTop-log.clientHeight<=80)},{passive:true});
   const resize=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(current())pinBottom();else resize.disconnect()}):null;resize?.observe(log);resize?.observe(stream);
   const detach=new MutationObserver(()=>{if(!current()||!shell.isConnected){clearTimeout(pollTimer);resize?.disconnect();detach.disconnect();if(scrollFrame)cancelAnimationFrame(scrollFrame)}});detach.observe(shell.getRootNode(),{childList:true,subtree:true});
   let recognition=null,voiceObserver=null,voiceConsent=false;
   function stopDictation(){const active=recognition;recognition=null;voiceObserver?.disconnect();voiceObserver=null;if(active){active.onresult=null;active.onerror=null;active.onend=null;try{active.abort()}catch(_){}}dictate.setAttribute('aria-pressed','false');dictate.setAttribute('aria-label','Start voice to text');if(voiceStatus.textContent==='Listening…')voiceStatus.textContent='Dictation stopped.';controls()}
   function toggleDictation(){
    if(!current()||sending)return;
    if(recognition){try{recognition.stop()}catch(_){stopDictation()}return}
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Recognition){voiceStatus.textContent='Browser dictation is unavailable. Use your iPad keyboard microphone or dictate in Notes and paste here.';return}
    if(!voiceConsent){if(!window.confirm('Browser voice-to-text may send microphone audio to Apple or your browser speech provider. BLACKCELL only inserts editable text; nothing is sent to Gunner until you press Send. Continue?'))return;voiceConsent=true}
    const start=question.selectionStart??question.value.length,end=question.selectionEnd??start,original=question.value;
    let active;try{active=new Recognition()}catch(_){voiceStatus.textContent='Voice-to-text could not initialize.';return}
    recognition=active;active.lang=navigator.language||'en-US';active.continuous=false;active.interimResults=false;
    dictate.setAttribute('aria-pressed','true');dictate.setAttribute('aria-label','Stop voice to text');voiceStatus.textContent='Listening…';controls();
    active.onresult=event=>{if(recognition!==active||!current()||!shell.isConnected){stopDictation();return}const words=Array.from(event.results).filter(r=>r.isFinal).map(r=>r[0].transcript.trim()).filter(Boolean).join(' ');if(!words)return;const base=question.value,unchanged=base===original,pos=unchanged?start:(question.selectionStart??base.length),tail=unchanged?end:(question.selectionEnd??pos);const left=base.slice(0,pos),right=base.slice(tail),space=left&&!/\s$/.test(left)?' ':'';question.value=(left+space+words+(right&&!/^\s/.test(right)?' ':'')+right).slice(0,question.maxLength);const caret=Math.min(question.value.length,left.length+space.length+words.length);question.setSelectionRange(caret,caret);voiceStatus.textContent='Dictation added. Review before sending.';controls()};
    active.onerror=event=>{if(recognition!==active)return;voiceStatus.textContent=event.error==='not-allowed'||event.error==='service-not-allowed'?'Microphone denied or browser speech service unavailable. Check Safari website permissions.':'Dictation unavailable ('+String(event.error||'unknown')+'). Try again or use Notes.';stopDictation()};
    active.onend=()=>{if(recognition!==active)return;if(voiceStatus.textContent==='Listening…')voiceStatus.textContent='Dictation ended.';stopDictation()};
    try{voiceObserver=new MutationObserver(()=>{if(!shell.isConnected||!current())stopDictation()});voiceObserver.observe(shell.getRootNode(),{childList:true,subtree:true});active.start()}catch(_){voiceStatus.textContent='Unable to start browser dictation. Check microphone permission.';stopDictation()}
   }
   const pending=()=>records.some(r=>['queued','running'].includes(r.state));
   const hiddenJobs=new Set(),commands=E('div',null,'gc-commands'),diagnostic=E('pre',null,'gunner-telemetry');
   diagnostic.hidden=true;
   composer.prepend(diagnostic,commands);
   function chip(name,fn){
    const b=button(name,fn);commands.append(b);return b;
   }
   function repeat(text){
    if(!current()||busy||pending()||!ready||recognition||!text){status.textContent='Wait for Gunner to be ready.';return}
    void run(true,text);
   }
   const integrity=chip('+ Integrity report',()=>{if(admin())repeat('Integrity report')});
   const diagnose=chip('Run diagnostic',async()=>{
    if(!admin())return;
    if(!diagnostic.hidden){diagnostic.hidden=true;diagnose.textContent='Run diagnostic';return}
    diagnose.disabled=true;
    try{
     const {status:s}=await journal.localGunner('infrastructure_status');
     if(!current())return;
     const age=Date.now()-Date.parse(s?.captured_at);
     if(!(age>=-60000&&age<300000))throw Error();
     const free=s.memory?.MemAvailable_kib;
     const lines=[s.captured_at+' · '+(s.state||'Status unavailable'),Number.isFinite(free)?(free/1048576).toFixed(2)+' GiB RAM available':'RAM unavailable'];
     for(const [name,service] of Object.entries(s.services||{})){
      const cpu=s.resource_stats?.[name]?.cpu;
      lines.push(name+' · '+(service?.state||'unknown')+' · CPU '+(cpu??'unavailable'));
     }
     diagnostic.textContent=lines.join('\n');
    }catch{diagnostic.textContent='No fresh server snapshot available.'}
    finally{if(current()){diagnose.disabled=false;diagnostic.hidden=false;diagnose.textContent='Close diagnostic'}}
   });
   if(!admin()){integrity.remove();diagnose.remove();diagnostic.remove()}
   const clearView=chip('Clear context',()=>{
    if(!current()||pending()||busy)return;
    if(hiddenJobs.size){hiddenJobs.clear();clearView.textContent='Clear context'}
    else{
     for(const row of personalRecords())hiddenJobs.add(row.id);
     if(hiddenJobs.size)clearView.textContent='Restore history';
     status.textContent='View cleared. Server context, saved memory and history are unchanged.';
    }
    diagnostic.hidden=true;diagnose.textContent='Run diagnostic';forceBottom=true;draw();controls();
   });
   clearView.title='Hide current chat history in this view only. Server context and memory are retained.';
   const exportLog=chip('Export log',()=>{
    if(!current())return;
    const rows=personalRecords().slice().reverse().map(r=>({created:r.created,question:r.question,answer:r.answer,state:r.state}));
    if(!rows.length){status.textContent='No messages to export.';return}
    const a=E('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));
    a.download='Gunner-'+new Date().toISOString().slice(0,10)+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    status.textContent='Export requested for '+rows.length+' loaded conversations.';
   });
   exportLog.title='Download loaded conversations across pages as JSON';
   function replyTools(reply,row){
    const meta=reply.querySelector('.gunner-chat-meta'),tools=E('span',null,'gc-tools');
    meta.append(tools);
    function action(label,path,fn){
     const b=button('',fn);b.title=label;b.setAttribute('aria-label',label);
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),line=document.createElementNS(svg.namespaceURI,'path');
     svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');line.setAttribute('d',path);
     svg.append(line);b.append(svg);tools.append(b);return b;
    }
    action('Copy','M8 8h12v13H8zM4 16V3h12v2',async()=>{
     if(!current())return;
     try{await navigator.clipboard.writeText(row.answer);if(current())status.textContent='Reply copied.'}
     catch{if(current())status.textContent='Clipboard unavailable. Select the reply to copy it.'}
    });
    action('Regenerate','M20 10a8 8 0 1 0-1 7M20 4v6h-6',()=>repeat(row.question));
    if(!admin())return;
    const save=action('Save to Memory','M5 3h14v18l-7-5-7 5z',async()=>{
     if(!admin())return;
     const text=window.prompt('Review this reply before saving it as an approved lesson. Remove unverified claims or secrets. Maximum 2,000 characters.',row.answer)?.trim();
     if(!text||!current())return;
     if(text.length>2000){status.textContent='Lesson too long. Select up to 2,000 characters.';return}
     if(!window.confirm('Approve and save this lesson for future conversations?')||!admin())return;
     save.disabled=true;
     try{await journal.localGunner('learning_add',{kind:'lesson',text});if(current())status.textContent='Approved lesson saved.'}
     catch{if(current()){save.disabled=false;status.textContent='Save unconfirmed. Check learning records before retrying.'}}
    });
   }
   function renderSteps(body,text){
    if(text.includes('```')){body.append(textBlock(text));return}
    const lines=text.split('\n'),step=line=>{
     const numbered=line?.match(/^\s*(\d{1,3})[.)]\s+(.+)$/);
     const named=line?.match(/^\s*(?:\*\*)?(\d{1,3})[.)]\s+(?:\*\*)?([^:\n]{1,48}?)(?:\*\*)?(?:\s*[:：]\s*|\s+[–—-]\s+|\*\*\s+)(?:\*\*)?\s*(.+)$/);
     if(named)return named;
     return numbered&&[line,numbered[1],'Step',numbered[2]];
    };
    let plain=[];
    function flush(){if(plain.join('\n').trim())body.append(textBlock(plain.join('\n')));plain=[]}
    for(let i=0;i<lines.length;){
     const group=[];let j=i;
     while(j<lines.length){
      const m=step(lines[j]);if(!m||group.length&&+m[1]!==+group.at(-1)[1]+1)break;
      group.push(m);j++;while(j<lines.length&&!lines[j].trim())j++;
     }
     if(group.length<2){plain.push(lines[i++]);continue}
     flush();const grid=E('div',null,'gc-grid');
     for(const [,n,title,description] of group){
      const card=E('section'),tag=E('strong',null,'gc-tag');
      tag.append(E('span',n.padStart(2,'0')),document.createTextNode(' '+title.replace(/\*\*/g,'')));
      card.append(tag,textBlock(description));grid.append(card);
     }
     body.append(grid);i=j;
    }
    flush();
   }
   function controls(){integrity.disabled=busy||!ready||pending()||!!recognition;clearView.disabled=busy||pending();send.disabled=busy||!ready||pending()||!!recognition||!question.value.trim();dictate.disabled=sending;refresh.disabled=busy;count.textContent=question.value.length+' / '+question.maxLength}
   function bubble(role,text,meta,thinking=false){
    const turn=E('article',null,'gunner-chat-turn'+(role==='You'?' owner':'')),body=E('div',null,'gunner-chat-bubble');turn.append(E('span',role,'gunner-chat-name'));
    if(thinking){const dots=E('span',null,'gunner-chat-dots');dots.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)dots.append(E('i'));body.append(dots,document.createTextNode(text))}else{
     // Preserve the original evidence and keep ordinary replies and questions intact.
     const report=role==='Gunner'?String(text).search(/\bRecord\s*:?\s*(?=[a-f\d]{8}-[a-f\d-]{27}\b)|^\s*(?:Baseline\s+\d{4}-\d\d-\d\d|Integrity report\b|\d+\/\d+ correct\b)/im):-1;
     if(report<0){if(role==='Gunner')renderSteps(body,String(text));else body.append(textBlock(text))}
     else{
      if(report)body.append(textBlock(text.slice(0,report)));
      body.append(E('pre',text.slice(report),'gunner-telemetry'));
     }
    }
    turn.append(body,E('span',meta,'gunner-chat-meta'));return turn;
   }
   const imageCache=new Map();
   function sourceLink(url,screenshot=false){try{const u=new URL(url);if(u.protocol!=='https:'||(!screenshot&&u.hostname!=='commons.wikimedia.org')||u.port||u.username||u.password||!u.hostname.includes('.')||/(^|\.)blackcellcorp\.com$/i.test(u.hostname)||/^(?:\d+\.)+\d+$/.test(u.hostname))return null;return u.href}catch(_){return null}}
   function imageCard(item){
    const screenshot=item.kind==='Website screenshot';
    const card=E('figure',null,'gunner-chat-image-card'),frame=E('button',null,'gunner-chat-image-frame'),notice=E('small',screenshot?'Loading archived website screenshot…':'Loading server-checked photograph…'),caption=E('figcaption');
    frame.type='button';frame.disabled=true;frame.style.minHeight='90px';frame.setAttribute('aria-label','Enlarge image');card.append(frame,notice,caption);caption.append(E('strong',String(item.title||'Public photograph')),E('small','Credit: '+String(item.artist||'See source')+' · '+String(item.license||'See source')));
    const url=sourceLink(item.url,screenshot);if(url){const a=E('a',screenshot?'Open captured website':'View original source and license');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';caption.append(a)}
    if(!/^[a-f0-9-]{36}$/.test(item.record)||!Number.isInteger(item.index)||item.index<0||item.index>2){notice.textContent='Invalid archived image reference.';return card}
    const key=item.record+':'+item.index;
    if(!imageCache.has(key)){const request=journal.localGunner('image_preview',{id:item.record,index:item.index}).then(data=>{if(data.mime!=='image/jpeg'||typeof data.preview!=='string'||data.preview.length>240000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data.preview))throw Error('Invalid image preview');return 'data:image/jpeg;base64,'+data.preview});imageCache.set(key,request);request.catch(()=>imageCache.delete(key));if(imageCache.size>30)imageCache.delete(imageCache.keys().next().value)}
    imageCache.get(key).then(src=>{if(!current()||!card.isConnected)return;const img=E('img');img.alt=String(item.title||'Public photograph');img.width=Number(item.width)||960;img.height=Number(item.height)||640;img.decoding='async';img.onload=()=>{notice.textContent=screenshot?'Archived Chromium capture · public read-only session':'Server-retrieved preview · classification not independently verified';frame.disabled=false;if(current())pinBottom()};img.onerror=()=>{notice.textContent='Screenshot or photograph could not render. Try Open saved image below.';frame.disabled=true};const openSaved=E('button','Open saved image','vostek-action');openSaved.type='button';openSaved.onclick=()=>{const encoded=src.slice(src.indexOf(',')+1);const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));const a=document.createElement('a');a.href=url;a.download=screenshot?'gunner-website-screenshot.jpg':'gunner-research-image.jpg';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)};caption.append(openSaved);img.src=src;frame.append(img);
     frame.onclick=()=>{if(!current())return;const viewer=E('dialog',null,'gunner-chat-image-viewer'),close=button('Close image',()=>viewer.close()),full=E('img');full.alt=img.alt;full.src=src;viewer.append(close,full,E('small',img.alt));viewer.addEventListener('close',()=>viewer.remove(),{once:true});shell.append(viewer);try{viewer.showModal()}catch(_){viewer.remove()}}
    }).catch(()=>{if(card.isConnected)notice.textContent='Archived image unavailable. Refresh to try again.'});
    return card
   }
   function personalRecords(){return records.filter(r=>!hiddenJobs.has(r.id)&&(selected?groups[selected].ids.has(r.id):!groups.some(g=>g.ids.has(r.id)))).filter(r=>r.mode==='chat'||((r.mode==='legacy'||!r.mode)&&!/(?:verified VOSTEK briefing|Measured activity \(server-calculated\)|Gunner.s recommended priority:)/i.test(String(r.answer||''))))}
   function changePage(delta){const max=Math.max(0,Math.ceil(personalRecords().length/PAGE_SIZE)-1);pageOffset=Math.min(max,Math.max(0,pageOffset+delta));forceBottom=pageOffset===0;setFollowing(forceBottom);draw(true)}
   function buildReply(row,time){
    if(['queued','running'].includes(row.state)){const stage=row.state==='queued'?'Queued…':row.progress||'Thinking…';const partial=typeof row.partial_answer==='string'?row.partial_answer:'';const live=bubble('Gunner',partial||stage,stage,!partial);if(partial){live.classList.add('gunner-chat-live');live.querySelector('.gunner-chat-bubble')?.append(E('span','▍','gunner-chat-live-caret'))}return live}
    const meta=time+(row.mode==='legacy'||!row.mode?' · Earlier archived response':'')+(row.state==='failed'?' · Failed':'')+(row.memory_status&&row.memory_status!=='not requested'?' · '+row.memory_status:'');
    const reply=bubble('Gunner',row.answer||row.error||'No response saved.',meta);if(row.state==='completed'&&Array.isArray(row.images))for(const item of row.images.slice(0,3))reply.querySelector('.gunner-chat-bubble')?.append(imageCard(item));
    if(row.state==='completed'&&row.answer)replyTools(reply,row);
    return reply
   }
   function draw(pageChanged=false){
    showThreads();paintMeter();
    const personal=personalRecords(),max=Math.max(0,Math.ceil(personal.length/PAGE_SIZE)-1);
    if(forceBottom){pageOffset=0;setFollowing(true);forceBottom=false}
    pageOffset=Math.min(pageOffset,max);
    const start=pageOffset*PAGE_SIZE,visible=personal.slice(start,start+PAGE_SIZE).reverse(),wanted=new Set(visible.map(r=>r.id));
    const anchor=!following&&!pageChanged?Array.from(stream.children).find(n=>n.dataset.job&&n.getBoundingClientRect().bottom>log.getBoundingClientRect().top):null;
    const anchorY=anchor?.getBoundingClientRect().top,oldTop=log.scrollTop;
    for(const [id,item] of rendered)if(!wanted.has(id)){item.node.remove();rendered.delete(id)}
    if(!visible.length){if(!stream.querySelector('.gunner-chat-empty')){const empty=E('div',null,'gunner-chat-empty');empty.append(E('strong','Start a conversation'),E('p','Ask Gunner about his interests, your ideas, or anything you would like to discuss.'));stream.append(empty)}}
    else stream.querySelector('.gunner-chat-empty')?.remove();
    for(const [i,row] of visible.entries()){
     const sig=JSON.stringify([row.state,row.answer,row.error,row.memory_status,row.partial_answer,row.progress,row.images]);
     const time=new Date(row.created).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
     let item=rendered.get(row.id);
     if(!item){const node=E('div',null,'gunner-chat-pair');node.dataset.job=row.id;node.append(bubble('You',row.question,time));item={node,reply:buildReply(row,time),sig};node.append(item.reply);rendered.set(row.id,item)}
     else if(item.sig!==sig){const reply=buildReply(row,time);item.reply.replaceWith(reply);item.reply=reply;item.sig=sig}
     if(stream.children[i]!==item.node)stream.insertBefore(item.node,stream.children[i]||null)
    }
    older.disabled=pageOffset>=max;newer.disabled=pageOffset===0;latest.disabled=pageOffset===0&&following;
    historyLabel.textContent=personal.length?'Showing '+(start+1)+'–'+Math.min(start+PAGE_SIZE,personal.length)+' of '+personal.length+' recent (newest first)':'No conversations';
    if(following&&pageOffset===0)pinBottom();
    else if(pageChanged)log.scrollTop=log.scrollHeight;
    else if(anchor?.isConnected&&Number.isFinite(anchorY))log.scrollTop+=anchor.getBoundingClientRect().top-anchorY;
    else log.scrollTop=oldTop;
   }
   async function run(submit,command=null){
    if(busy||!current())return;stop();busy=true;controls();
    try{
     let outgoing=null;
     if(submit){const text=command??question.value.trim();if(!text||pending()||!ready)return;sending=true;status.textContent='Sending to private Gunner…';const ack=await journal.localGunner('start',{question:text,remember:admin()&&command===null&&remember.checked,mode:'chat'});if(!current())return;outgoing={id:ack?.job?.id??ack?.job_id??ack?.id,text};if(command===null){question.value='';remember.checked=false}forceBottom=true}
     const active=!submit&&records.find(r=>['queued','running'].includes(r.state));if(active){const data=await journal.localGunner('status',{id:active.id});if(!current())return;if(!data.job||data.job.id!==active.id)throw Error('Missing live response');records=records.map(r=>r.id===active.id?data.job:r)}else{const data=await journal.localGunner('list');if(!current())return;if(outgoing&&selected){
      const match=outgoing.id??data.jobs.find(j=>j.question===outgoing.text&&!records.some(r=>r.id===j.id))?.id;
      if(match!=null){const group=groups[selected];group.ids.add(match);if(group.ids.size===1&&!group.renamed)group.title=outgoing.text.slice(0,60)}
     }
     records=data.jobs}ready=true;const live=records.find(r=>['queued','running'].includes(r.state));connection.textContent=live?'Processing on private server':'Private server connected · chat v3';status.textContent=live?(live.progress||'Gunner is preparing a response…'):'Private conversation · bounded recent history · no cloud fallback';draw();
    }catch(err){if(current()){ready=false;connection.textContent='Connection needs attention';status.textContent=String(err?.message||err)+' · Refresh before sending again. Your draft is retained unless submission was acknowledged.'}}
    finally{sending=false;if(current()){busy=false;controls();if(ready&&pending())schedule(()=>{if(current())void run(false)})}}
   }
   composer.onsubmit=event=>{event.preventDefault();if(!send.disabled)void run(true)};
   question.oninput=()=>{controls();paintMeter()};question.onkeydown=event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229&&!recognition){event.preventDefault();if(!send.disabled)void run(true)}};
   controls();void run(false);return {getDraft:()=>({groups,selected,text:question.value,remember:admin()&&remember.checked}),isSending:()=>sending,stopDictation,focus:()=>question.focus()};
}

/* Dedicated Dominion dialog: no VOSTEK window, navigation, or visibility changes. */
export function createGunnerPrivateChat({shadow,journal,allowed}){
 const E=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n};
 const button=(label,fn,primary=false)=>{const b=E('button',label,'vostek-action'+(primary?' primary':''));b.type='button';b.onclick=fn;return b};
 const textBlock=text=>{const node=E('p');node.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65';for(const part of String(text??'').split(/(\*\*[^*\n]+\*\*)/g)){if(part.startsWith('**')&&part.endsWith('**'))node.append(E('strong',part.slice(2,-2)));else node.append(document.createTextNode(part))}return node};
 const dialog=E('dialog',null,'ud-gunner-dialog'),style=E('style'),workspace=E('div',null,'ud-gunner-workspace'),status=E('div','Connecting to private Gunner…','ud-gunner-status');
 dialog.id='udGunnerPrivateChat';dialog.setAttribute('aria-label','Gunner Thompson — Private Chat');status.setAttribute('role','status');
 style.textContent=GUNNER_CHAT_CSS+`
 .ud-gunner-dialog{box-sizing:border-box!important;position:fixed!important;inset:0!important;margin:auto!important;width:min(1080px,calc(100vw - 24px))!important;max-width:calc(100vw - 24px)!important;height:min(780px,calc(100dvh - 24px))!important;max-height:calc(100dvh - 24px)!important;padding:0!important;background:var(--bg-void,#090b0d)!important;color:var(--text-main,#f0f0f0)!important;border:1px solid #353940!important;border-radius:8px!important;overflow:hidden!important;box-shadow:0 20px 85px #000c;font:14px -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}
 dialog.ud-gunner-dialog{background:linear-gradient(165deg,#ffffff07,transparent 35%),rgba(14,16,20,.88)!important;border:1px solid #ffffff29!important;border-radius:14px!important;box-shadow:inset 0 1px #ffffff2e,0 24px 76px #000b,0 0 42px #b3152921;backdrop-filter:blur(24px) saturate(125%)}
 dialog.ud-gunner-dialog::backdrop{background:#03040755}
 .ud-gunner-workspace .gunner-chat{background:transparent}
 .ud-gunner-dialog .gunner-chat-head{background:radial-gradient(ellipse at top,#a51f3026,transparent 75%),linear-gradient(#ffffff06,#12141977);border-bottom:1px solid #ffffff12}
 .ud-gunner-dialog .gunner-chat-identity strong{letter-spacing:.08em;text-transform:uppercase}
 .ud-gunner-dialog .gunner-chat-log{background:#06070977}
 .ud-gunner-dialog .gunner-chat-bubble{border-radius:9px;background:linear-gradient(145deg,#202329ed,#15181bed);border:1px solid #ffffff1c}
 .ud-gunner-dialog .owner .gunner-chat-bubble{background:linear-gradient(140deg,#32171bd9,#1e1115ed);border:1px solid #a339465e}
 .ud-gunner-dialog .gunner-chat-compose{background:#16191fc9}
 .ud-gunner-dialog .gunner-chat-compose textarea{background:#090b0e;border-radius:9px;box-shadow:inset 0 2px 5px #0006}
 .ud-gunner-dialog .gunner-chat-compose textarea:focus{border-color:#c74657;outline:1px solid #c7465755}
 .ud-gunner-dialog .gunner-chat .vostek-action{border-radius:7px;box-shadow:inset 0 1px #ffffff16}
 .ud-gunner-dialog:not([open]){display:none!important}.ud-gunner-dialog[open]{display:flex!important;flex-direction:column}.ud-gunner-dialog::backdrop{background:#0009}
 .ud-gunner-workspace{flex:1;min-height:0;min-width:0;display:flex}.ud-gunner-dialog .gunner-chat{flex:1;height:auto;min-height:0;width:100%;border:0;border-radius:0}.ud-gunner-dialog .gunner-chat-close{font-size:20px;line-height:1;min-width:36px;padding:5px}.ud-gunner-dialog .gunner-chat-head{gap:8px}
 .ud-gunner-status{flex:none;padding:8px 14px;background:#101216;border-top:1px solid #ffffff18;color:#a5a7aa;font:11px/1.5 ui-monospace,monospace;overflow-wrap:anywhere}
 @media(max-width:600px){.ud-gunner-dialog{width:100vw!important;max-width:100vw!important;height:100dvh!important;max-height:100dvh!important;border-radius:0!important}.ud-gunner-dialog .gunner-chat-head{padding:10px}.ud-gunner-dialog .gunner-chat .vostek-action{padding:8px}.ud-gunner-dialog .gunner-chat-identity strong{font-size:13px}}
 `;
 dialog.append(style,workspace,status);shadow.append(dialog);
 let timer=null,epoch=0,disposed=false,view=null,draft=null;
 function stop(){if(timer!==null){clearTimeout(timer);timer=null}}
 function release(){epoch++;stop();if(view){view.stopDictation();draft=view.getDraft()}view=null;workspace.replaceChildren()}
 function close(){if(view?.isSending()){status.textContent='Sending your message. Close after the server acknowledges it.';return false}release();if(dialog.open)dialog.close();return true}
 dialog.addEventListener('cancel',event=>{event.preventDefault();close()});dialog.addEventListener('close',()=>{if(!dialog.open&&view)release()});
 return {open(){if(disposed||!allowed()||dialog.open)return;status.textContent='Connecting to private Gunner…';const e=++epoch;dialog.showModal();view=mountGunnerConversation({E,button,textBlock,workspace,status,journal,current:()=>!disposed&&dialog.open&&allowed()&&epoch===e,stop,schedule:fn=>{timer=setTimeout(fn,1500)},onClose:close,draft})},close,dispose(){disposed=true;release();draft=null;if(dialog.open)dialog.close();dialog.remove()}};
}
export function createVostekWorkspace({shadow,alive,userId='',getIntakeCount=()=>null,saveKnowledgePhoto=null,readKnowledgePhoto=null,listKnowledgePhotos=()=>[],isolateKnowledgePhoto=null,journal=null,onVisibility=()=>{}}){
 const E=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n};
 const dialog=E('dialog',null,'dialog vostek-shell');dialog.setAttribute('aria-label','BLACKCELL VOSTEK 3.0');
 const css=E('style',`
 .dialog.vostek-shell{box-sizing:border-box!important;width:min(1740px,98vw)!important;max-width:98vw!important;height:min(1080px,96dvh)!important;max-height:96dvh!important;padding:0!important;overflow:hidden!important;background:#090a0c!important;border:1px solid #353941!important;border-radius:15px!important;color:#edf0f5!important;box-shadow:0 24px 100px #000d;font:13px system-ui,sans-serif}
 .vostek-shell::backdrop{background:#020305!important;backdrop-filter:none!important}
 .vostek-shell *{box-sizing:border-box}.vostek-frame{height:100%;display:flex;flex-direction:column;min-height:0}
 .vostek-header{display:flex;align-items:center;gap:14px;padding:13px 18px;border-bottom:1px solid #30343c;background:linear-gradient(105deg,#1b1c22,#0c0d10 70%);flex:none}
 .vostek-logo{width:46px;height:46px;display:grid;place-items:center;background:linear-gradient(145deg,#402532,#19151c);color:#ef9caf;border:1px solid #754050;border-radius:10px;font:800 29px system-ui;flex:none}
 .vostek-name{min-width:0;flex:1}.vostek-name small{display:block;color:#a2a8b3;font:600 9px system-ui;letter-spacing:.16em}.vostek-name strong{font:750 23px system-ui;letter-spacing:.15em;color:#f2f3f5}.vostek-name span{display:block;font:11px system-ui;color:#a8afba}
 .vostek-header-status{font:600 10px system-ui;color:#b8bdc6;letter-spacing:.07em;border:1px solid #41454d;background:#1d2026;padding:7px 9px;border-radius:6px}
 .vostek-shell button,.vostek-shell select{font:inherit}.vostek-shell .vostek-close{border:1px solid #373c46;background:#1b1e24;color:#d7dce4;border-radius:7px;font-size:22px;padding:3px 12px;cursor:pointer}
 .vostek-body{flex:1;min-height:0;display:grid;grid-template-columns:204px minmax(0,1fr);overflow:hidden}
 .vostek-tabs{background:#111318;border-right:1px solid #2f323a;padding:10px 8px;overflow:auto;scrollbar-width:thin;min-height:0}
 .vostek-group{font-size:9px;letter-spacing:.11em;color:#888f9a;padding:13px 8px 6px;font-weight:700}
 .vostek-shell .vostek-tab{display:flex;gap:8px;align-items:center;width:100%;text-align:left;border:1px solid transparent;background:transparent;color:#b4bbc6;border-radius:6px;padding:9px 7px;cursor:pointer;line-height:1.3;font-size:11px}
 .vostek-tab:hover{background:#24272d!important}.vostek-shell .vostek-tab[aria-selected=true]{background:#35212b;border-color:#663646;color:#fff;box-shadow:inset 2px 0 #d16a82}
 .vostek-tab-symbol{width:17px;flex:none;color:#a8b1bf;font-size:15px;text-align:center}.vostek-tab-name{flex:1}.vostek-tab-state{width:5px;height:5px;flex:none;border-radius:50%;background:#626a77}.vostek-tab-state.live{background:#83b99f}
 .vostek-notice{font:12px system-ui;color:#f0c1c9;padding:8px 16px;background:#321c24;margin:0}
 .vostek-content{min-height:0;min-width:0;overflow:hidden}.vostek-embedded[hidden],.vostek-notice[hidden],.vostek-page[hidden]{display:none!important}.vostek-content>.vostek-embedded{height:100%!important;width:100%!important;max-width:none!important;max-height:none!important;box-sizing:border-box!important}
 .vostek-page{height:100%;overflow:auto;scrollbar-width:thin;padding:clamp(14px,2.5vw,32px);background:radial-gradient(ellipse at 100% 0%,#201721 0%,#0d0f13 47%,#0b0c0f 80%)}
 .vostek-page h2{margin:5px 0 8px!important;font-size:clamp(23px,3vw,36px);letter-spacing:-.04em;color:#f2f3f5}.vostek-page p{color:#a5aebc;line-height:1.6;margin:0 0 12px!important}
 ${GUNNER_CHAT_CSS}
 .vostek-kicker{color:#ce8d9d;font:700 10px system-ui;letter-spacing:.14em}.vostek-hero{border:1px solid #3c3541;border-radius:12px;padding:20px;background:linear-gradient(120deg,#1c1c24,#16151a);margin-bottom:18px}
 .vostek-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.vostek-shell .vostek-action{background:#252932;color:#e4e8ee;border:1px solid #414650;border-radius:7px;padding:10px 13px;cursor:pointer}.vostek-shell .vostek-action.primary{background:#6a3043;border-color:#a3546b;color:white}
 .vostek-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:10px;margin:12px 0 22px}
 .vostek-shell .vostek-card{display:flex;flex-direction:column;gap:7px;min-width:0;text-align:left;padding:15px;background:#17191f;border:1px solid #343741;border-radius:9px;color:#e4e8ee;cursor:pointer}
 .vostek-shell .vostek-card:hover{background:#24232c;border-color:#754653}.vostek-card strong{font-size:13px;color:#f0f1f4}.vostek-card small{color:#9ca4b1;line-height:1.45;font-size:11px}.vostek-card-mark{color:#bf9ba8;font-size:20px}
 .vostek-badge{color:#9ca7b5;font:600 9px system-ui;letter-spacing:.07em}.vostek-badge.live{color:#98c8ad}
 .vostek-flow{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin:12px 0 22px}.vostek-step{padding:9px 12px;border:1px solid #48404f;border-radius:6px;background:#24202c;color:#d9cce5;font-size:11px}.vostek-arrow{color:#8a919d}
 .vostek-section-title{font-size:11px!important;letter-spacing:.1em;color:#b7bec9;margin:16px 0 7px!important}
 .vostek-foot{flex:none;padding:7px 15px;border-top:1px solid #2d3038;background:#111318;color:#a1a9b5;font-size:10px;line-height:1.4}
 .vostek-stage-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0}
 .vostek-stage-panel{min-width:0;min-height:168px;padding:16px;border:1px solid #30363e;border-radius:10px;background:linear-gradient(145deg,#171b21,#0d1014);display:flex;flex-direction:column;gap:10px}
 .vostek-stage-panel h3{margin:0!important;font-size:15px;color:#f1f4f7}.vostek-stage-panel p{font-size:12px;margin:0!important}.vostek-stage-panel .vostek-action{margin-top:auto;align-self:flex-start}
 .vostek-stage-number{color:#83b6aa;font:700 10px system-ui;letter-spacing:.14em}.vostek-stage-state{color:#a6b4c2;font:600 10px system-ui;text-transform:uppercase}
  .vostek-pipeline{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:12px 0 20px}.vostek-pipeline-label{grid-column:1/-1;margin:6px 0 0!important}.vostek-roadmap-review{border:1px solid #30363e;border-radius:10px;background:#13171c;padding:16px;margin:18px 0}.vostek-roadmap-review h3{font-size:15px;margin:0 0 8px}.vostek-roadmap-review p:last-child{margin-bottom:0!important}
 .vostek-pipeline .vostek-action{text-align:left;min-height:66px;font-weight:650;font-size:11px;white-space:normal}
 .vk-header{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:18px}.vk-header h2{margin:6px 0!important}.vk-layout{display:grid;grid-template-columns:215px minmax(0,1fr);gap:16px;align-items:start}
 .vk-side,.vk-main,.vk-editor{min-width:0;border:1px solid #30353d;background:#101217;border-radius:12px;padding:16px}.vk-side h3,.vk-main h3,.vk-editor h3{margin:0 0 10px!important;font-size:15px;color:#f0f2f5}.vk-side label,.vk-filters label{display:grid;gap:6px;color:#a6b1bf;font-size:11px}.vk-side select,.vk-filters input,.vk-filters select,.vk-editor select{width:100%;background:#090b0f;color:#e9edf3;border:1px solid #3a424d;border-radius:7px;padding:9px;font:inherit}.vk-side .vostek-action{width:100%;text-align:left;margin:4px 0}.vk-side .vostek-action.primary{background:#1d342d;border-color:#477e68}
 .vk-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 16px}.vk-metric{padding:12px;border:1px solid #343a43;border-radius:9px;background:#171a20}.vk-metric strong{display:block;font-size:24px;font-variant-numeric:tabular-nums;color:#f0f2f5}.vk-metric small{color:#a0aab6}
 .vk-filters{display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:10px;margin-bottom:15px}.vk-uniform{border:1px solid #333942;background:#14171d;border-radius:10px;padding:14px;margin-top:12px}.vk-uniform-head{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.vk-patterns{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:9px}.vk-pattern{border:1px solid #3a424b;background:#101319;border-radius:8px;padding:12px;display:grid;gap:7px;overflow-wrap:anywhere}.vk-pattern strong{font-size:15px}.vk-pattern p{font-size:11px;margin:0!important}.vk-state{font-size:10px;letter-spacing:.06em;color:#b5c2d0}.vk-editor{margin:0 0 15px;background:#15181e}.vk-editor .vostek-kform textarea{min-height:90px;resize:vertical}.vk-editor .vostek-kform label:last-child{grid-column:1/-1}.vk-empty{padding:25px 12px;text-align:center;border:1px dashed #434a55;border-radius:10px}.vk-notice{font-size:11px!important;color:#aab4bf!important}.vk-pattern .vostek-action{font-size:11px;padding:7px 10px}
 @media(max-width:1000px){.vk-layout{grid-template-columns:1fr}.vk-side{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.vk-side h3,.vk-side .vk-notice{grid-column:1/-1}}
 @media(max-width:550px){.vk-filters,.vk-side{grid-template-columns:1fr}.vk-metric{padding:8px}.vk-metric strong{font-size:19px}}
 .vk-pattern:has(.vk-photo-panel){grid-column:1/-1}.vk-photo-panel{margin-top:12px;padding:14px;background:#0b0d10;border:1px solid #3a434d;border-radius:10px}.vk-photo-panel h4{margin:0 0 10px;font-size:13px}.vk-photo-types{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.vk-photo-types button{font-size:11px!important;padding:7px 9px!important}.vk-photo-types .primary{background:#21372e!important;border-color:#487b67!important}.vk-photo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(125px,100%),1fr));gap:8px;margin:10px 0}.vk-photo-item{display:grid;gap:6px;padding:7px;min-width:0;border:1px solid #343c46;border-radius:8px;overflow-wrap:anywhere}.vk-photo-preview{display:grid;place-items:center;aspect-ratio:4/3;background:#171c23;border-radius:5px;overflow:hidden;color:#a1aab7;text-align:center;font-size:11px}.vk-photo-preview img{width:100%;height:100%;object-fit:contain}.vk-photo-drop{width:100%;min-height:80px;border:1px dashed #727f8e!important;background:#141921!important;white-space:normal}.vk-photo-drop[data-drag=true]{background:#23382e!important}.vk-photo-picker{display:grid;gap:8px;margin:8px 0}.vk-photo-picker select{max-width:100%;min-width:0;background:#151a20;color:#ecf0f5;border:1px solid #414952;border-radius:6px;padding:9px}.vk-photo-rights{display:flex;gap:6px;align-items:center;font-size:11px;color:#c6cbd2}.vk-photo-rights input{width:auto!important}
 .vk-reference-hub{padding:16px;border:1px solid #527568;background:#111b18;border-radius:12px;margin:16px 0}.vk-reference-hub>label{display:grid;gap:6px;color:#bdc8c4;font-size:12px}.vk-reference-hub>label>select{min-width:0;width:100%;padding:10px;background:#0b1110;color:#e5efeb;border:1px solid #435e53;border-radius:8px}.vk-reference-hub .vk-photo-panel{background:#0c1210}.vk-reference-hub .vk-photo-drop{min-height:116px;font-size:13px!important}.vk-reference-hub .vk-photo-panel h4{display:none}
 .vk-layout{grid-template-columns:180px minmax(0,1fr) minmax(300px,390px);gap:12px;align-items:start}.vk-main,.vk-side,.vk-inspector{border:1px solid #2c3038;border-radius:12px;background:#101116;min-width:0;padding:12px}.vk-inspector{position:sticky;top:0;max-height:calc(96dvh - 170px);overflow:auto;scrollbar-width:thin}.vk-header h2{font-size:27px!important}.vk-header{align-items:center;margin-bottom:12px}.vk-header .vostek-actions{margin-top:0}.vk-side .vostek-action{background:transparent;border-color:transparent;padding:10px 8px;font-size:12px}.vk-metrics{gap:6px;margin-bottom:9px}.vk-metric{padding:9px;background:#15171c}.vk-metric strong{font-size:22px}.vk-metric small{font-size:10px}.vk-uniform{background:transparent;border:0;padding:0;margin:15px 0}.vk-uniform-head{margin-bottom:8px;border-bottom:1px solid #2d3037;padding-bottom:5px}.vk-uniform-head h3{font-size:12px!important;margin:0!important}.vk-patterns{grid-template-columns:repeat(auto-fit,minmax(min(165px,100%),1fr));gap:10px}.vostek-shell .vk-record-card{cursor:pointer;text-align:left;display:flex;flex-direction:column;padding:0;gap:0;overflow:hidden;color:#eef0f4;background:#17191f;border:1px solid #353a44;border-radius:10px;min-width:0}.vostek-shell .vk-record-card[aria-pressed=true]{border-color:#cf8da3;box-shadow:0 0 0 1px #cf8da3}.vk-card-cover{width:100%;aspect-ratio:16/10;background:#20252c;display:grid;place-items:center;overflow:hidden;color:#9fa6b0;font-size:11px;text-align:center}.vk-card-cover img{width:100%;height:100%;object-fit:cover}.vk-card-info{display:grid;gap:6px;padding:11px}.vk-card-info strong{font-size:13px}.vk-card-info small{color:#abb0bb;font-size:10px}.vk-card-info p{font-size:11px}.vk-service-status{font-size:10px;text-transform:uppercase;color:#bfc5ce;letter-spacing:.05em}.vk-service-status[data-status=Current]{color:#9fc9b0}.vk-service-status[data-status=Historical]{color:#d4b49a}.vk-reference-hub{margin:0;padding:0;background:transparent;border:0}.vk-reference-hub>h3{margin:8px 0!important;font-size:16px}.vk-reference-hub .vk-photo-panel{background:#111318;padding:10px;border:1px solid #30343d}.vk-reference-hub .vk-photo-drop{min-height:72px;font-size:12px!important}.vk-reference-hub .vk-photo-types{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.vk-reference-hub .vk-photo-types button{padding:7px 3px!important;font-size:10px!important}.vk-reference-hub .vk-photo-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.vk-reference-hub .vk-photo-item .vostek-action{font-size:10px;padding:6px}.vk-editor{background:transparent;border:0;padding:0}.vk-inspector .vostek-kform{grid-template-columns:minmax(0,1fr)}.vk-shared{margin:14px 0;border-top:1px solid #363943;padding-top:12px}.vk-shared-row{padding:7px 0;border-bottom:1px solid #252830}.vk-shared-row>label{display:flex;align-items:center;gap:7px;font-size:12px}.vk-shared-fields{display:grid;gap:5px;margin-top:7px}.vk-shared-fields[hidden]{display:none}.vk-shared-fields input,.vk-shared-fields select{background:#0b0d10;color:#eee;border:1px solid #3b414a;border-radius:6px;padding:7px;min-width:0;width:100%}.vk-inspector a{display:block;margin:8px 0}
 @media(max-width:1250px){.vk-layout{grid-template-columns:155px minmax(0,1fr)}.vk-inspector{grid-column:2;position:static;max-height:none}.vk-side{grid-row:1/3;display:block}}
 @media(max-width:800px){.vk-layout{grid-template-columns:minmax(0,1fr)}.vk-side{grid-row:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.vk-inspector{grid-column:auto}.vk-patterns{grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr))}}
 .vostek-kform{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}.vostek-kform label{display:flex;flex-direction:column;gap:6px;font-size:12px;color:#b9c5d1}
 .vostek-kform input,.vostek-kform textarea{width:100%;background:#0b0e12;border:1px solid #3b4551;color:#f0f2f5;border-radius:7px;padding:10px;font:inherit}
 @media(max-width:1000px){.vostek-stage-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.vostek-pipeline{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @media(max-width:550px){.vostek-stage-grid,.vostek-kform{grid-template-columns:minmax(0,1fr)}}
 .vostek-mobile{display:none!important;min-width:0;color:#e6e8eb;background:#22252c;border:1px solid #474b55;border-radius:6px;padding:8px}
 /* Active legacy tools retain the full width on smaller desktop/tablet screens. */
 @media(max-width:1450px){.vostek-body[data-layout=live]{grid-template-columns:minmax(0,1fr)}.vostek-body[data-layout=live]>.vostek-tabs{display:none}.vostek-frame[data-layout=live] .vostek-mobile{display:block!important;max-width:230px}}
 @media(max-width:850px){.dialog.vostek-shell{height:96dvh!important;width:98vw!important}.vostek-body{grid-template-columns:minmax(0,1fr)}.vostek-tabs{display:none}.vostek-mobile{display:block!important;width:100%;max-width:none!important;order:5}.vostek-header{padding:9px;gap:8px;flex-wrap:wrap}.vostek-name strong{font-size:18px}.vostek-name span{font-size:10px}.vostek-logo{width:34px;height:34px;font-size:22px}.vostek-header-status{display:none}.vostek-page{padding:13px}.vostek-hero{padding:15px}.vostek-grid{grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr))}}
 .vk-side .vk-branch-button{display:flex;align-items:center;gap:8px;min-height:56px;padding:8px 6px;white-space:normal;box-sizing:border-box}
 .vk-branch-flag{display:block;flex:none;width:42px;height:34px;object-fit:contain;border:1px solid #ffffff24;border-radius:4px;background:#080a0e}
 .vk-branch-words{display:grid;min-width:0;gap:3px}.vk-branch-words strong{font-size:11px;line-height:1.3;overflow-wrap:anywhere}.vk-branch-words small{font-size:10px;color:#9da6b3}
 .vk-active-branch{display:flex;align-items:center;gap:14px;margin:0 0 14px;padding:12px;background:#17191e;border:1px solid #30353d;border-radius:10px}.vk-active-branch .vk-branch-flag{width:90px;height:72px}.vk-active-branch h3{margin:5px 0!important;font-size:19px}.vk-flag-source{font-size:10px;color:#9bb9d7}
 @media(prefers-reduced-motion:no-preference){.vostek-card,.vostek-tab{transition:background .15s,border-color .15s}}
 `);
 const frame=E('div',null,'vostek-frame'),header=E('header',null,'vostek-header');
 const logo=E('div','V','vostek-logo');logo.setAttribute('aria-hidden','true');const name=E('div',null,'vostek-name');name.append(E('small','BLACKCELL CORPORATION'),E('strong','VOSTEK 3.0'),E('span','V2 fifteen-stage roadmap · archival uniform recognition'));
 const status=E('span','15-STAGE ROADMAP · V1 LIVE TOOLS','vostek-header-status');
 const tabs=E('nav',null,'vostek-tabs');tabs.setAttribute('aria-label','VOSTEK workspaces');
 const mobile=E('select',null,'vostek-mobile');mobile.setAttribute('aria-label','Select VOSTEK section');
 const notice=E('p',null,'vostek-notice');notice.hidden=true;notice.setAttribute('role','status');
 const body=E('div',null,'vostek-body'),host=E('div',null,'vostek-content'),page=E('section',null,'vostek-page');page.hidden=true;host.append(page);
 const foot=E('div','PRIVATE ARCHIVAL INTELLIGENCE · V1 tools retain existing authentication · V3 service integrations are in development','vostek-foot');
 let modules=null,active=null,disposed=false,visible=false;const buttons=new Map(),sections=new Map(SECTIONS.map(s=>[s[0],s]));
 function notify(message){notice.textContent=message;notice.hidden=!message}
 function setVisible(value){if(visible===value)return;visible=value;onVisibility(value)}
 function activeModule(){return active&&modules?.[sections.get(active)?.[4]]}
 function action(label,key,primary=false){const b=E('button',label,'vostek-action'+(primary?' primary':''));b.type='button';b.onclick=()=>choose(key);return b}
 function card(s){const b=E('button',null,'vostek-card');b.type='button';b.append(E('span',s[3],'vostek-card-mark'),E('strong',s[1]),E('small',s[6]),E('span',s[4]?'EXISTING V1 TOOL':'V3 INTEGRATION PENDING','vostek-badge'+(s[4]?' live':'')));b.onclick=()=>choose(s[0]);return b}
 const knowledgeKey=userId?'bc.vostek.knowledge-drafts.v1.'+userId:'';
 let knowledgeDrafts=[],knowledgeRows=[],knowledgeStorage=false,knowledgeSyncing=false,knowledgeSyncError='',legacyKnowledge=[],legacyReadError=false;
 // Legacy recovery data is read-only. Never remove or overwrite this key.
 let legacyRaw=null;
 if(knowledgeKey){try{legacyRaw=localStorage.getItem(knowledgeKey);const raw=JSON.parse(legacyRaw||'[]');if(Array.isArray(raw))legacyKnowledge=raw;else legacyReadError=true}catch{legacyReadError=true}}
 function exportLegacyKnowledge(){if(legacyRaw===null)return;const url=URL.createObjectURL(new Blob([legacyRaw],{type:'application/json'})),a=E('a');a.href=url;a.download='BLACKCELL-VOSTEK-device-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 knowledgeDrafts=legacyKnowledge.map(normalizeKnowledgeDraft).filter(Boolean);
 async function syncKnowledge(){
  if(knowledgeSyncing||photoBusy||ke)return;
  knowledgeSyncing=true;knowledgeStorage=false;knowledgeSyncError='';
  if(active==='knowledge')renderPage(sections.get('knowledge'));
  try{
   if(!journal)throw Error('Private knowledge service unavailable.');
   await journal.list('knowledge');
   for(const raw of legacyKnowledge){if(!alive())return;const record=normalizeKnowledgeDraft(raw);if(record)await journal.save('knowledge',null,0,record)}
   const rows=await journal.list('knowledge');
   if(!alive())return;
   knowledgeRows=rows.filter(x=>normalizeKnowledgeDraft(x.payload));knowledgeDrafts=knowledgeRows.map(x=>normalizeKnowledgeDraft(x.payload));
   knowledgeStorage=true;photoRecord=-1;
   if(knowledgeDrafts.length&&!knowledgeDrafts.some(r=>r.country===kc&&knowledgeBranch(r,kb))){kc=knowledgeDrafts[0].country;kb=knowledgeDrafts[0].branch}
   kmessage=knowledgeDrafts.length+' records loaded from BLACKCELL private server.';
   if(legacyReadError||legacyKnowledge.some(x=>!normalizeKnowledgeDraft(x)))kmessage+=' Some legacy data requires manual recovery; original local copy retained.';
  }catch(e){knowledgeSyncError=String(e?.message||e);knowledgeStorage=false}
  finally{knowledgeSyncing=false;if(alive()&&active==='knowledge')renderPage(sections.get('knowledge'))}
 }
 async function persistKnowledge(index,record){
  if(!knowledgeStorage||!journal||!alive())throw Error('Server connection required. Nothing saved.');
  const prior=index<0?null:knowledgeRows[index];if(index>=0&&!prior)throw Error('Reload the server records.');
  const row=await journal.save('knowledge',prior?.id||crypto.randomUUID(),prior?.revision||0,record);
  if(!alive())throw Error('Session closed. Reopen to verify saved record.');
  const normalized=normalizeKnowledgeDraft(row.payload);if(!normalized)throw Error('Invalid server receipt.');
  if(index<0){knowledgeRows.push(row);knowledgeDrafts.push(normalized)}else{knowledgeRows[index]=row;knowledgeDrafts[index]=normalized}
 }
 function pipeline(){
  const grid=E('div',null,'vostek-pipeline');
  VOSTEK_STAGES.forEach((stage,i)=>{if(i===0||i===5||i===13)grid.append(E('h3',i===0?'FOUNDATION · 01–05':i===5?'PROPOSED EXPANSION · 06–13':'PROPOSED CERTIFICATION · 14–15','vostek-section-title vostek-pipeline-label'));grid.append(action(String(i+1).padStart(2,'0')+'  '+stage.title,stage.id,active===stage.id))});
  return grid;
 }
 function stagePage(stage){
  const i=VOSTEK_STAGES.indexOf(stage),hero=E('div',null,'vostek-hero');
  hero.append(E('div','VOSTEK V2 / STEP '+String(i+1).padStart(2,'0'),'vostek-kicker'),E('h2',stage.title),E('p',stage.summary),E('p','Operational tools are labeled V1. Unconnected V2 functions do not generate simulated results.'));
  if(i===0||i===3){const n=getIntakeCount();hero.append(E('p',Number.isInteger(n)&&n>=0?n.toLocaleString()+' media in current loaded intake catalog':'Intake count unavailable'))}
  page.append(hero,pipeline());const grid=E('div',null,'vostek-stage-grid');
  stage.panels.forEach(([label,detail,key,state],j)=>{const panel=E('article',null,'vostek-stage-panel');panel.append(E('span','0'+(j+1)+' / '+state,'vostek-stage-number'),E('h3',label),E('p',detail));if(key)panel.append(action('Open '+sections.get(key)[1],key));else panel.append(E('span','V2 SERVICE REQUIRED','vostek-stage-state'));grid.append(panel)});
  page.append(grid);
  if(stage.roadmap){const review=E('section',null,'vostek-roadmap-review');review.append(E('h3','Validation & archive requirements'),E('p','Status: proposed · not deployed or validated.'),E('p',stage.validation),E('p','Measured results: not available. Future reports require server-backed version history, dataset provenance, test date, reviewer approval and actual measured metrics. This roadmap page does not create or save validation records.'));page.append(review)}
  const nav=E('div',null,'vostek-actions');if(i>0)nav.append(action('← Previous stage',VOSTEK_STAGES[i-1].id));if(i<VOSTEK_STAGES.length-1)nav.append(action('Next stage →',VOSTEK_STAGES[i+1].id,true));nav.append(action('Military knowledge foundation','knowledge'));page.append(nav);
 }
 let kc='United States',kb='U.S. Army',kq='',ks='All',ke=null,kmessage='',photoRecord=-1,photoKind='Camouflage only',photoBusy=false;const photoURLs=new Set();
 function clearKnowledgePreviews(){for(const u of photoURLs)URL.revokeObjectURL(u);photoURLs.clear();previewQueue=[]}
 const previewCache=new Map();let previewQueue=[],previewActive=0;
 if(knowledgeDrafts.length&&!knowledgeDrafts.some(r=>r.country===kc&&knowledgeBranch(r,kb))){kc=knowledgeDrafts[0].country;kb=knowledgeDrafts[0].branch}
 const usBranches=[...Object.keys(US_KNOWLEDGE_BRANCH_FLAGS),'Shared-service / Unknown'];
 function branchFlagNode(country,branch){
  const f=knowledgeBranchFlag(country,branch);if(!f)return null;
  const image=E('img',null,'vk-branch-flag');image.alt=f.name+' service flag';image.referrerPolicy='no-referrer';image.decoding='async';image.loading='lazy';image.draggable=false;image.title=f.name+' service flag';image.onerror=()=>{image.remove()};image.src=f.url;return image;
 }
 function knowledgePage(){
  const redraw=()=>renderPage(sections.get('knowledge'));
  const cmd=(label,fn,primary=false)=>{const b=E('button',label,'vostek-action'+(primary?' primary':''));b.type='button';b.onclick=()=>{if(!photoBusy&&!knowledgeSyncing)fn()};return b};
  const discardEdit=()=>!ke||window.confirm('Discard unsaved knowledge changes?');
  const select=(values,current,fn)=>{const n=E('select');for(const value of values){const o=E('option',value);o.value=value;n.append(o)}n.value=current;n.onchange=()=>{if(!photoBusy)fn(n.value);else n.value=current};return n};
  const head=E('div',null,'vk-header'),copy=E('div');copy.append(E('div','VOSTEK / KNOWLEDGE & DATA','vostek-kicker'),E('h2','Military Knowledge Foundation'),E('p','KNOWLEDGE STUDIO · BUILD 20261214-SERVER-RECOVERY1','vostek-kicker'));
  const headActions=E('div',null,'vostek-actions');const add=cmd('+ Add knowledge record',()=>{if(!discardEdit())return;ke={index:-1,record:{country:kc,branch:kb,lifecycle:'Unknown'}};redraw()},true);add.disabled=!knowledgeStorage;headActions.append(add,cmd('Sync server / recover this device',()=>void syncKnowledge()),cmd('Reference Library (V1)',()=>choose('library')));if(legacyRaw!==null)headActions.append(cmd('Export device recovery copy',exportLegacyKnowledge));head.append(copy,headActions);page.append(head);
  const layout=E('div',null,'vk-layout'),side=E('aside',null,'vk-side'),main=E('section',null,'vk-main'),inspector=E('aside',null,'vk-inspector');layout.append(side,main,inspector);page.append(layout);
  side.append(E('h3','Countries & branches'));
  const countries=[...new Set(['United States',kc,...knowledgeDrafts.map(r=>r.country)])];
  const cl=E('label','Country');cl.append(select(countries,kc,v=>{if(!discardEdit()){cl.querySelector('select').value=kc;return}kc=v;kb=v==='United States'?'U.S. Army':knowledgeDrafts.find(r=>r.country===v)?.branch||'Unknown';ke=null;kq='';redraw()}));side.append(cl);
  const branches=[...new Set([...(kc==='United States'?usBranches:[]),kb,...knowledgeDrafts.filter(r=>r.country===kc).flatMap(r=>[r.branch,...r.sharedBranches.map(x=>x.branch)])])];
  side.append(E('div','SERVICE BRANCHES','vk-state'));
  for(const b of branches){const count=knowledgeDrafts.filter(r=>r.country===kc&&knowledgeBranch(r,b)).length;const tile=cmd('',()=>{if(!discardEdit())return;kb=b;ke=null;kq='';redraw()},kb===b);tile.classList.add('vk-branch-button');tile.setAttribute('aria-pressed',String(kb===b));const flag=branchFlagNode(kc,b);if(flag)tile.append(flag);const words=E('span',null,'vk-branch-words');words.append(E('strong',b),E('small',count+' '+(count===1?'record':'records')));tile.append(words);side.append(tile)}
  side.append(E('p','Private server knowledge records. No automatic training or model changes.','vk-notice'));
  const scoped=knowledgeDrafts.filter(r=>r.country===kc&&knowledgeBranch(r,kb)),metrics=E('div',null,'vk-metrics');
  for(const [v,label] of [[new Set(scoped.map(r=>r.uniform.toLowerCase())).size,'Uniform groups'],[scoped.length,'Knowledge records'],[scoped.reduce((n,r)=>n+r.photos.length,0),'Photo links']]){const m=E('div',null,'vk-metric');m.append(E('strong',String(v)),E('small',label));metrics.append(m)}
  const branchTitle=E('div',null,'vk-active-branch');const selectedFlag=branchFlagNode(kc,kb);if(selectedFlag)branchTitle.append(selectedFlag);const branchCopy=E('div');branchCopy.append(E('div',kc,'vostek-kicker'),E('h3',kb));const flagSource=knowledgeBranchFlag(kc,kb);if(flagSource){const link=E('a','Service flag reference','vk-flag-source');link.href=flagSource.source;link.target='_blank';link.rel='noopener noreferrer';branchCopy.append(link)}branchTitle.append(branchCopy);
  main.append(branchTitle,E('h3','Uniform & camouflage library'),metrics,E('p','Knowledge drafts and photo links require the BLACKCELL private server. Originals use the private media vault. These are not verified server training records. Source review is required.','vk-notice'));
  if(kmessage){const status=E('p',kmessage,'vk-notice');status.setAttribute('role','status');main.append(status)}
  main.append(E('p','All branches: '+knowledgeDrafts.length+' visible records · This device: '+legacyKnowledge.length+' legacy records found','vk-notice'));
  main.append(E('p','Device storage origin: '+location.origin+' · '+(legacyRaw===null?'No matching local key found':'Local key present')+'. Records saved under another sign-in or website origin are not automatically accessible.','vk-notice'));
  if(legacyReadError)main.append(E('p','Legacy browser storage could not be read. Do not clear website data.','vk-notice'));
  if(knowledgeSyncing)main.append(E('p','Checking private server and recovering this device’s records…','vk-notice'));else if(!knowledgeStorage)main.append(E('p','Server sync unavailable. Editing disabled; any displayed local recovery copy is read-only. '+knowledgeSyncError,'vk-notice'));
  if(ke){
   const editor=E('section',null,'vk-editor'),form=E('div',null,'vostek-kform'),inputs={};editor.append(E('h3',ke.index<0?'New knowledge record':'Edit knowledge record'),E('p','Uniform identity, service history and evidence.','vk-notice'));
   for(const [key,label] of [['country','Country'],['branch','Military branch'],['uniform','Uniform name'],['pattern','Camouflage / pattern'],['aliases','Common names / aliases'],['era','Era / service dates'],['lifecycle','Service status'],['source','Source URL (optional HTTPS)'],['notes','Distinguishing details / evidence']]){
    const wrap=E('label',label);let input;
    if(key==='lifecycle')input=select(['Unknown','Current','Historical','Transitional'],ke.record[key]||'Unknown',()=>{});
    else{input=E(key==='notes'?'textarea':'input');input.value=ke.record[key]||'';input.maxLength=key==='notes'?1000:350;if(key==='uniform')input.placeholder='e.g. Army Combat Uniform (ACU)';if(key==='pattern')input.placeholder='e.g. Universal Camouflage Pattern (UCP)';if(key==='aliases')input.placeholder='e.g. Army Digital, ACU Digital'}
    wrap.append(input);form.append(wrap);inputs[key]=input;
   }
   const shared=E('section',null,'vk-shared'),branchInputs=[];
   shared.append(E('h3','Shared-service usage'),E('p','Select additional branches only when supported. Record their own dates and status; unknown is valid.','vk-notice'));
   const candidates=[...new Set([...(ke.record.country==='United States'?usBranches.filter(b=>b!=='Shared-service / Unknown'):branches),...(ke.record.sharedBranches||[]).map(b=>b.branch)])].filter(b=>b!==ke.record.branch);
   for(const branch of candidates){
    const saved=(ke.record.sharedBranches||[]).find(b=>b.branch===branch),line=E('div',null,'vk-shared-row'),label=E('label'),check=E('input');check.type='checkbox';check.checked=!!saved;label.append(check,E('span',branch));const extra=E('div',null,'vk-shared-fields'),era=E('input');era.placeholder='Service dates (optional)';era.setAttribute('aria-label',branch+' service dates');era.value=saved?.era||'';
    const lifecycle=select(['Unknown','Current','Historical','Transitional'],saved?.lifecycle||'Unknown',()=>{});lifecycle.setAttribute('aria-label',branch+' service status');const source=E('input');source.placeholder='HTTPS source (optional)';source.setAttribute('aria-label',branch+' source');source.value=saved?.source||'';extra.append(era,lifecycle,source);extra.hidden=!check.checked;check.onchange=()=>{extra.hidden=!check.checked};line.append(label,extra);shared.append(line);branchInputs.push({branch,check,era,lifecycle,source});
   }
   const result=E('p','');result.setAttribute('role','status');
   const save=cmd('Save reference draft',async()=>{
    if(!alive()||!knowledgeStorage)return;
    const sharedBranches=branchInputs.filter(x=>x.check.checked).map(x=>({branch:x.branch,era:x.era.value,lifecycle:x.lifecycle.value,source:x.source.value}));
    if(sharedBranches.some(x=>x.source&&!normalizeSharedBranches([x],'').length)){result.textContent='Additional branch sources must be valid HTTPS URLs.';return}
    const r=normalizeKnowledgeDraft({...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])),photos:ke.record.photos,sharedBranches});
    if(!r){result.textContent='Country, branch and uniform are required. If provided, the source must be a valid HTTPS URL.';return}
    if(ke.index<0&&knowledgeDrafts.length>=500){result.textContent='Knowledge record limit reached.';return}
    photoBusy=true;save.disabled=true;try{const index=ke.index;await persistKnowledge(index,r);kc=r.country;kb=r.branch;photoRecord=index<0?knowledgeDrafts.length-1:index;ke=null;kq='';ks='All';kmessage='Knowledge draft saved on the private server. Source review still required.'}catch(e){result.textContent='Save not confirmed: '+String(e?.message||e);return}finally{photoBusy=false;save.disabled=!knowledgeStorage}redraw()
   },true);save.disabled=!knowledgeStorage;
   editor.append(form,shared,save,cmd('Cancel',()=>{ke=null;redraw()}),result);inspector.append(editor);
  }
  const referenceHub=E('section',null,'vk-reference-hub');
  referenceHub.append(E('div','REFERENCE INSPECTOR','vostek-kicker'),E('h3','Camouflage Reference Library'));
  const eligible=knowledgeDrafts.map((record,index)=>({record,index})).filter(x=>x.record.country===kc&&knowledgeBranch(x.record,kb)&&x.record.pattern.trim());
  if(eligible.length){
   if(!eligible.some(x=>x.index===photoRecord))photoRecord=eligible[0].index;
   const label=E('label','Select uniform / camouflage record'),picker=E('select');
   for(const {record,index} of eligible){const option=E('option',record.uniform+' — '+record.pattern);option.value=String(index);picker.append(option)}
   picker.value=String(photoRecord);picker.onchange=()=>{if(photoBusy){picker.value=String(photoRecord);return}photoRecord=Number(picker.value);redraw()};label.append(picker);referenceHub.append(label);const selected=knowledgeDrafts[photoRecord],usage=knowledgeBranch(selected,kb);referenceHub.append(E('h3',selected.pattern),E('p',selected.uniform+' · '+usage.lifecycle+' · '+(usage.era||'Dates unknown'),'vk-notice'),E('p',selected.notes||'No evidence notes recorded.'));if(selected.sharedBranches.length)referenceHub.append(E('p','Shared with '+[selected.branch,...selected.sharedBranches.map(b=>b.branch)].join(', '),'vk-notice'));if(usage.source){const link=E('a','Open evidence source','vostek-action');link.href=usage.source;link.target='_blank';link.rel='noopener noreferrer';referenceHub.append(link)}else referenceHub.append(E('p','No source recorded · review required','vk-state'));referenceHub.append(cmd('Edit selected record',()=>{ke={index:photoRecord,record:{...selected}};redraw()}),photoPanel(selected,photoRecord));
  }else{referenceHub.append(E('p','No saved camouflage records in this branch. Add a knowledge record with a camouflage name, save it, then upload photos here.'),cmd('+ Create camouflage record',()=>{ke={index:-1,record:{country:kc,branch:kb,lifecycle:'Unknown'}};redraw()},true))}
  if(!ke)inspector.append(referenceHub);
  const filters=E('div',null,'vk-filters'),ql=E('label','Search uniform, pattern or alias'),search=E('input');search.type='search';search.placeholder='Search this branch';search.value=kq;ql.append(search);const sl=E('label','Service status');sl.append(select(['All','Current','Historical','Transitional','Unknown'],ks,v=>{ks=v;renderGroups()}));filters.append(ql,sl);main.append(filters);
  const groupHost=E('div',null,'vk-library-grid');main.append(groupHost);
  function showPreview(hash,target,name){
   if(!readKnowledgePhoto||!hash)return;
   target.textContent='Loading preview…';
   const paint=blob=>{if(!alive()||!target.isConnected)return;if(!blob){target.textContent='Preview unavailable';return}const u=URL.createObjectURL(blob);photoURLs.add(u);const img=E('img');img.alt=name;img.onload=img.onerror=()=>{URL.revokeObjectURL(u);photoURLs.delete(u)};img.src=u;target.replaceChildren(img)};
   if(!listKnowledgePhotos().some(p=>p.hash===hash)){target.textContent='Original unavailable';return}if(previewCache.has(hash)){queueMicrotask(()=>paint(previewCache.get(hash)));return}
   previewQueue.push({hash,target,paint});queueMicrotask(pump);
  }
  function pump(){
   while(previewActive<3&&previewQueue.length){const j=previewQueue.shift();if(!j.target.isConnected||!alive())continue;previewActive++;
    Promise.resolve().then(()=>readKnowledgePhoto(j.hash)).then(blob=>{if(blob&&alive()&&j.target.isConnected){previewCache.set(j.hash,blob);while(previewCache.size>24)previewCache.delete(previewCache.keys().next().value)}j.paint(blob)},()=>j.paint(null)).finally(()=>{previewActive--;pump()});
   }
  }
  function photoPanel(r,index){
   const panel=E('section',null,'vk-photo-panel'),status=E('p','');status.setAttribute('role','status');
   const refresh=()=>{if(active==='knowledge'&&alive())redraw()};
   const write=photos=>persistKnowledge(index,{...knowledgeDrafts[index],photos:normalizeKnowledgePhotos(photos)});
   panel.append(E('h4','Camouflage Reference Library'),E('p','New reference uploads are stored separately from Unsorted media and the ordinary gallery. Existing Unsorted references can be moved here without deleting their originals. Removing a link does not delete the original.','vk-notice'));
   const types=E('div',null,'vk-photo-types');
   for(const kind of KNOWLEDGE_PHOTO_KINDS){const n=r.photos.filter(p=>p.kind===kind).length;types.append(cmd(kind+' · '+n,()=>{if(!photoBusy){photoKind=kind;refresh()}},photoKind===kind))}
   panel.append(types);
   const rights=E('input');rights.type='checkbox';const rightsLabel=E('label',null,'vk-photo-rights');rightsLabel.append(rights,E('span','I have permission to use these photographs and verified their intended reference category.'));
   const input=E('input');input.type='file';input.accept='image/jpeg,image/png,image/gif,image/webp,image/avif';input.multiple=true;input.hidden=true;
   const drop=cmd('Drop reference photos here or click to upload',()=>{if(!photoBusy)input.click()});drop.className+=' vk-photo-drop';
   const library=E('select');library.setAttribute('aria-label','Choose existing private photo');const placeholder=E('option','Select a photo already in your archive');placeholder.value='';library.append(placeholder);const available=listKnowledgePhotos();
   for(const p of available.slice(0,5000)){if(r.photos.some(x=>x.hash===p.hash))continue;const o=E('option',p.name);o.value=p.hash;library.append(o)}
   const addExisting=cmd('Attach selected archive photo',async()=>{
    if(photoBusy||!alive()||!knowledgeStorage)return;if(!rights.checked){status.textContent='Confirm photo usage rights first.';return}
    const p=available.find(x=>x.hash===library.value);if(!p){status.textContent='Choose an archive photo.';return}
    if(knowledgeDrafts[index].photos.length>=60){status.textContent='60 photo links maximum per record.';return}
    try{photoBusy=true;await write([...knowledgeDrafts[index].photos,{...p,kind:photoKind,rights:true}]);if(photoKind==='Camouflage only'&&p.inbox&&isolateKnowledgePhoto){photoBusy=true;status.textContent='Separating linked camouflage original…';await isolateKnowledgePhoto(p.hash)}kmessage='Reference linked.'}catch(e){kmessage='Reference operation: '+String(e?.message||e).slice(0,180)}finally{photoBusy=false;refresh()}
   });
   async function upload(files){
    if(photoBusy||!alive()||!knowledgeStorage||!saveKnowledgePhoto)return;if(!rights.checked){status.textContent='Confirm photo usage rights first.';return}
    const items=Array.from(files).slice(0,10);if(!items.length)return;
    photoBusy=true;drop.disabled=addExisting.disabled=true;let added=0,failed=0,last='';
    try{for(const f of items){if(!alive())break;try{if(knowledgeDrafts[index].photos.length>=60)throw Error('60 photo links maximum per record.');status.textContent='Saving '+f.name+'…';const p=await saveKnowledgePhoto(f);if(!alive())break;if(!knowledgeDrafts[index].photos.some(x=>x.hash===p.hash)){await write([...knowledgeDrafts[index].photos,{...p,kind:photoKind,rights:true}]);added++}}catch(e){failed++;last=String(e?.message||e).slice(0,180)}}}
    finally{photoBusy=false;kmessage=added+' reference photo links saved · '+failed+' failed'+(last?' · '+last:'')+(files.length>10?' · first 10 files processed; add remaining separately.':'');refresh()}
   }
   input.onchange=()=>void upload(input.files);
   for(const ev of ['dragenter','dragover'])drop.addEventListener(ev,e=>{e.preventDefault();if(!photoBusy)drop.dataset.drag='true'});
   drop.addEventListener('dragleave',()=>{drop.dataset.drag='false'});drop.addEventListener('drop',e=>{e.preventDefault();drop.dataset.drag='false';void upload(e.dataTransfer?.files||[])});
   drop.disabled=!knowledgeStorage||!saveKnowledgePhoto;addExisting.disabled=!knowledgeStorage||!available.length;
   const picker=E('div',null,'vk-photo-picker');picker.append(rightsLabel,drop,input,library,addExisting,status);panel.append(picker);
   const photos=r.photos.filter(p=>p.kind===photoKind),gallery=E('div',null,'vk-photo-grid');
   for(const p of photos){const item=E('div',null,'vk-photo-item'),preview=E('div','Preview not loaded','vk-photo-preview');const view=cmd('Load preview',async()=>{
    if(!readKnowledgePhoto||!alive())return;view.disabled=true;try{const blob=await readKnowledgePhoto(p.hash);if(!preview.isConnected||!alive())return;if(!blob){preview.textContent='Preview unavailable';return}const u=URL.createObjectURL(blob);photoURLs.add(u);const img=E('img');img.alt=p.name;img.onload=img.onerror=()=>{URL.revokeObjectURL(u);photoURLs.delete(u)};img.src=u;preview.replaceChildren(img)}catch{preview.textContent='Preview unavailable'}finally{view.disabled=false}
   });
   const remove=cmd('Remove link',async()=>{if(photoBusy||!alive()||!knowledgeStorage)return;if(!window.confirm('Remove this reference link? The private original will remain.'))return;try{photoBusy=true;await write(knowledgeDrafts[index].photos.filter(x=>x.hash!==p.hash))}catch(e){status.textContent='Could not remove link: '+String(e?.message||e);return}finally{photoBusy=false}refresh()});
   item.append(preview,E('small',p.name),view);if(photos.indexOf(p)<6)showPreview(p.hash,preview,p.name);const location=available.find(x=>x.hash===p.hash&&x.isolated)||available.find(x=>x.hash===p.hash);if(location?.isolated)item.append(E('small','Private reference folder','vk-state'));else if(location?.inbox&&isolateKnowledgePhoto){item.append(E('small','Currently in Unsorted','vk-state'),cmd('Move out of Unsorted',async()=>{if(photoBusy||!alive())return;photoBusy=true;status.textContent='Moving reference original…';try{await isolateKnowledgePhoto(p.hash);kmessage='Reference moved out of Unsorted; original and link retained.'}catch(e){kmessage='Move not confirmed: '+String(e?.message||e).slice(0,180)}finally{photoBusy=false;refresh()}},true))}else item.append(E('small',location?'Linked from regular archive':'Original not currently available','vk-state'));item.append(remove);gallery.append(item)}
   if(!photos.length)gallery.append(E('p','No '+photoKind.toLowerCase()+' references attached.','vk-notice'));panel.append(gallery);return panel
  }
  function renderGroups(){
   groupHost.replaceChildren();const groups=knowledgeGroups(knowledgeDrafts,kc,kb,kq,ks);
   if(!groups.length){const empty=E('div',null,'vk-empty');empty.append(E('h3',scoped.length?'No matching records':'Start this branch'),E('p',scoped.length?'Change your search or status filter.':'Add a sourced uniform record. Each camouflage pattern gets its own entry.'));groupHost.append(empty);return}
   for(const group of groups){
    const outer=E('article',null,'vk-uniform'),gh=E('div',null,'vk-uniform-head');gh.append(E('h3',group.title),E('span',group.records.length+' pattern record(s)','vk-state'));outer.append(gh);
    const grid=E('div',null,'vk-patterns');
    for(const {record:r,index} of group.records){
     const usage=knowledgeBranch(r,kb),tile=cmd('',()=>{if(ke)return;photoRecord=index;redraw();if(window.innerWidth<1100)page.querySelector('.vk-inspector')?.scrollIntoView({block:'start'})},false);tile.className='vk-pattern vk-record-card';tile.setAttribute('aria-pressed',String(photoRecord===index));tile.disabled=!!ke;
     const cover=E('div','No camouflage reference','vk-card-cover'),p=r.photos.find(x=>x.kind==='Camouflage only')||r.photos[0];if(p)showPreview(p.hash,cover,p.name);
     const info=E('div',null,'vk-card-info'),state=E('span',usage.lifecycle,'vk-service-status');state.dataset.status=usage.lifecycle;
     info.append(state,E('strong',r.pattern||'No pattern specified'),E('p',usage.era||'Service dates unknown'),E('small',r.photos.length+' photos · '+(r.sharedBranches.length?'Shared-service':'Single branch')),E('small','Source review required','vk-state'));tile.append(cover,info);grid.append(tile);
    }
    outer.append(grid);groupHost.append(outer);
   }
  }
  search.oninput=()=>{if(photoBusy){search.value=kq;return}kq=search.value;renderGroups()};renderGroups();
 }
 function visualV2Page(){
  const cmd=(label,fn,primary=false)=>{const b=E('button',label,'vostek-action'+(primary?' primary':''));b.type='button';b.onclick=fn;return b};
  const hero=E('div',null,'vostek-hero');
  hero.append(E('div','VOSTEK / VISUAL V2','vostek-kicker'),E('h2','Visual V2 Evaluation Lab'),E('p','Private server-backed report history for the isolated synthetic textile evaluation. No live runtime connection, model execution, archive access or production classification is available in this lab.'));
  const actions=E('div',null,'vostek-actions'),status=E('p','Checking private report journal…'),history=E('div',null,'vostek-grid');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const input=E('textarea');input.rows=7;input.placeholder='Paste evaluation-report.json contents from the isolated server report';input.setAttribute('aria-label','Synthetic evaluation report JSON');input.style.cssText='width:100%;background:#101217;color:#edf0f5;border:1px solid #414650;border-radius:7px;padding:10px;resize:vertical';
  const file=E('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Import evaluation report JSON');
  const label=E('p','Import numerical benchmark reports only. No images, names, archive paths or personal data are required. Imported metrics are owner-supplied, not a live server attestation.');
  let busy=false;
  const refresh=cmd('Refresh server history',()=>void load());
  const save=cmd('Save report to private server',()=>void store(),true);
  const current=()=>alive()&&active==='visualv2'&&hero.isConnected;
  function lock(value){busy=value;refresh.disabled=value;save.disabled=value||!journal;file.disabled=value;input.disabled=value}
  async function load(){
   if(busy||!current())return;lock(true);
   try{if(!journal)throw Error('Private journal unavailable');const rows=await journal.list('validation');if(!current())return;
    const reports=rows.filter(x=>x.payload?.kind==='visual-v2-report').map(x=>({report:normalizeVisualV2Report(x.payload),receipt:x})).filter(x=>x.report).sort((a,b)=>b.report.recorded_at.localeCompare(a.report.recorded_at));
    history.replaceChildren();
    for(const {report:r,receipt} of reports){const card=E('div',null,'vostek-card');card.style.cursor='default';card.append(E('strong',r.engine==='fixture-only'?'Synthetic fixture (not model output)':'DINOv2 Small · synthetic retrieval'),E('small',r.recorded_at),E('p','Top-1: '+r.hits_at_1+'/'+r.queries+' · Top-5: '+r.hits_at_5+'/'+r.queries+' · MRR: '+r.mean_reciprocal_rank.toFixed(3)),E('small','Run '+r.run_id),E('small','Server receipt: revision '+receipt.revision+' · '+receipt.savedAt),E('small','Owner-imported report; not real-world classification accuracy.'));history.append(card)}
    status.textContent=reports.length+' evaluation report(s) retrieved from private server.';if(!reports.length)history.append(E('p','No imported Visual V2 reports yet.'));
   }catch(e){if(current()){history.replaceChildren();status.textContent='Server history unavailable: '+String(e?.message||e)}}finally{lock(false)}
  }
  async function store(){
   if(busy||!current()||!journal)return;lock(true);
   try{if(input.value.length>250000)throw Error('Report too large');const raw=JSON.parse(input.value);const items=Array.isArray(raw)?raw:[raw];if(!items.length||items.length>100)throw Error('Expected 1–100 report records');
    const reports=items.map(normalizeVisualV2Report);if(reports.some(r=>!r))throw Error('Only valid synthetic V2 benchmark reports are accepted');if(new Set(reports.map(r=>r.run_id)).size!==reports.length)throw Error('Duplicate run IDs in import');
    for(const r of reports){if(!current())return;await journal.save('validation','visualv2-'+r.run_id,0,r)}
    if(current()){input.value='';file.value='';status.textContent='Server receipts received.'}
   }catch(e){if(current())status.textContent='Import stopped: '+String(e?.message||e)+' · Earlier records may already be saved; retry identical reports safely.';return}finally{lock(false)}
   if(current())await load()
  }
  file.onchange=async()=>{try{const f=file.files?.[0];if(!f)return;if(f.size>250000)throw Error('Report too large');const value=await f.text();if(current()&&!busy)input.value=value}catch(e){if(current())status.textContent=String(e?.message||e)}};
  actions.append(refresh,save);hero.append(label,file,input,actions,status);page.append(hero,E('h3','SERVER-BACKED REPORT HISTORY','vostek-section-title'),history);void load()
 }
 let gunnerEntryTab='chat';
 function localGunnerPage(){
  const hero=E('section',null,'vostek-hero'),nav=E('div',null,'vostek-actions'),workspace=E('section'),status=E('p','Connecting to private Gunner…');status.setAttribute('role','status');
  hero.append(E('div','BLACKCELL / GUNNER THOMPSON','vostek-kicker'),E('h2','Gunner Executive Intelligence'),E('p','Private Dolphin 3.0 · Ollama · Owner-reviewed learning. No paid model fallback.'),nav);page.append(hero,status,workspace);
  let tab='chat',epoch=0,timer=null,rows=[],busy=false,ready=false;
  const current=(e=epoch)=>alive()&&active==='executive'&&hero.isConnected&&e===epoch;
  function button(label,fn,primary=false){const b=E('button',label,'vostek-action'+(primary?' primary':''));b.type='button';b.onclick=fn;return b}
  function panel(title){const node=E('section',null,'vostek-hero');node.append(E('h3',title,'vostek-section-title'));return node}
  function textBlock(text){const node=E('p',null);node.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65';const pieces=String(text??'').split(/(\*\*[^*\n]+\*\*)/g);for(const part of pieces)if(part.startsWith('**')&&part.endsWith('**'))node.append(E('strong',part.slice(2,-2)));else node.append(document.createTextNode(part));return node}
  function stop(){if(timer!==null){clearTimeout(timer);timer=null}}
  function evidenceCard(row){
   const node=panel('Verified server evidence at request');let data;try{data=JSON.parse(row.snapshot||'{}')}catch(_){data={}}
   const today=data.days?.[0];if(!today){node.append(E('p','No live operational statistics were requested for this conversation.'));return node}
   node.append(E('small',today.day_utc+' UTC · captured '+String(data.captured_at||'unknown')));
   const grid=E('div',null,'vostek-grid'),labels={comparisons:'Crop comparisons',reference_reviews:'Reference submissions',validations:'Validation runs',inventory_jobs:'Inventory audits'};
   for(const [key,title] of Object.entries(labels)){const m=today.metrics?.[key],legacy=today.completed_target?.[key],done=m?.completed??legacy?.[0],target=m?.target??legacy?.[1];if(!Number.isInteger(done)||!Number.isInteger(target))continue;const card=E('div',null,'vostek-card'),progress=E('progress');progress.max=Math.max(1,target);progress.value=Math.min(done,target);progress.style.width='100%';progress.setAttribute('aria-label',title);card.append(E('strong',title),E('h2',done+' / '+target),progress,E('small',Math.max(0,target-done)+' remaining'));grid.append(card)}
   node.append(grid,E('p','Learned uniform classes (total): '+(data.learned_classes??'unavailable')),E('small',String(data.limits||'')));const details=E('details');details.append(E('summary','Original evidence record'),textBlock(row.snapshot));node.append(details);return node;
  }
  function personalChat(){const e=epoch;mountGunnerConversation({E,button,textBlock,workspace,status,journal,current:()=>current(e),stop,schedule:fn=>{timer=setTimeout(fn,1500)}})}
  function conversation(){
   const e=epoch,composer=panel(tab==='briefing'?'Executive briefing':'Personal conversation'),question=E('textarea'),remember=E('input'),label=E('label'),actions=E('div',null,'vostek-actions'),history=panel('Conversation history'),select=E('select'),out=E('section'),send=button('Send to Gunner',()=>void run(true),true),refresh=button('Refresh history',()=>void run(false));
   question.rows=4;question.maxLength=1000;question.placeholder=tab==='briefing'?'Ask Gunner to review VOSTEK and recommend priorities…':'Ask Gunner anything…';question.setAttribute('aria-label','Message for Gunner');question.style.cssText='width:100%;box-sizing:border-box;padding:12px;background:#101216;color:#edf0f5;border:1px solid #41454d;border-radius:10px;font:inherit;resize:vertical';
   remember.type='checkbox';remember.style.cssText='width:16px!important;height:16px!important;min-width:16px;margin:0!important;flex:none';label.style.cssText='display:flex;align-items:center;gap:10px;margin:12px 0';label.append(remember,document.createTextNode('Propose durable preferences for owner review'));actions.append(send,refresh);composer.append(question,label,actions);select.setAttribute('aria-label','Saved conversation');history.append(select,out);workspace.replaceChildren(composer,history);
   const hasPending=()=>rows.some(x=>['queued','running'].includes(x.state));function controls(){send.disabled=busy||!ready||hasPending();refresh.disabled=busy}
   function draw(){if(!current(e))return;out.replaceChildren();const row=rows.find(x=>x.id===select.value);if(!row){out.append(E('p','No saved conversations in this view.'));return}const user=panel('DIRECTOR'),reply=panel('GUNNER THOMPSON');user.append(textBlock(row.question));reply.append(E('small',new Date(row.created).toLocaleString()+' · '+row.state));if(['queued','running'].includes(row.state)){const waiting=E('p','◌  Gunner is thinking…');waiting.setAttribute('role','status');reply.append(waiting)}else reply.append(textBlock(row.answer||row.error||'No response'));if(row.mode==='legacy')reply.append(E('small','Archived response from an earlier runtime. Claims may be inaccurate; compare with original evidence.'));reply.append(E('small','Memory: '+(row.memory_status||'Not yet reported')));out.append(user,reply);if(row.mode==='briefing'||row.mode==='legacy')out.append(evidenceCard(row))}
   async function run(sendNow){if(busy||!current(e))return;stop();busy=true;controls();try{if(sendNow){const q=question.value.trim();if(!q)throw Error('Enter a message');await journal.localGunner('start',{question:q,remember:remember.checked,mode:tab});if(!current(e))return;question.value='';remember.checked=false;select.value=''}const result=await journal.localGunner('list');if(!current(e))return;rows=result.jobs;const old=select.value;select.replaceChildren();for(const row of rows.filter(x=>x.mode===tab||x.mode==='legacy'||!x.mode)){const opt=E('option',new Date(row.created).toLocaleString()+' · '+row.state+' · '+String(row.question).slice(0,65));opt.value=row.id;select.append(opt)}if([...select.options].some(x=>x.value===old))select.value=old;ready=true;status.textContent=hasPending()?'Gunner is processing a request on the private server.':'Private server connected';draw()}catch(err){if(current(e)){ready=false;status.textContent=String(err?.message||err)+' · Refresh history before retrying.'}}finally{if(current(e)){busy=false;controls();if(hasPending()&&ready)timer=setTimeout(()=>{if(current(e))void run(false)},4000)}}}
   select.onchange=draw;controls();void run(false)
  }
  function learning(){
   const e=epoch,form=panel(tab==='journal'?'AI Development Journal':'Learning & Memory Center'),kind=E('select'),input=E('textarea'),records=E('section'),details=panel('Legacy Mem0 review'),legacy=E('section'),save=button('Save owner-approved entry',()=>void add(),true),refresh=button('Refresh records',()=>void load()),showLegacy=button('Inspect stored Mem0 memories',()=>void loadLegacy());
   const options=tab==='journal'?[['journal','Development journal'],['objective','Development objective']]:[['fact','Verified fact'],['policy','Corporate policy'],['preference','Preference'],['correction','Correction'],['lesson','Lesson / curriculum']];
   for(const [value,title] of options){const o=E('option',title);o.value=value;kind.append(o)}input.rows=5;input.maxLength=2000;input.placeholder='Write the approved entry. Do not include credentials or secrets.';input.style.cssText='width:100%;padding:12px;box-sizing:border-box;background:#101216;color:#edf0f5;border:1px solid #41454d;border-radius:8px;font:inherit';kind.setAttribute('aria-label','Entry type');input.setAttribute('aria-label','Learning entry');form.append(E('p',tab==='journal'?'Record actual development events and goals. Journal entries are archived separately from fictional character memories.':'Teach Gunner approved facts, policies, lessons and corrections. New chat-extracted candidates require approval before use. Archiving excludes a record from future context but preserves its history.'),kind,input,save,refresh);workspace.replaceChildren(form,records);if(tab==='learning'){details.append(E('p','Earlier Mem0 records are retained but not trusted automatically. Review and import only appropriate text as pending knowledge.'),showLegacy,legacy);workspace.append(details)}
   let working=false;async function perform(fn){if(working||!current(e))return;working=true;save.disabled=true;refresh.disabled=true;showLegacy.disabled=true;try{await fn();if(current(e))status.textContent='Private learning store connected'}catch(err){if(current(e))status.textContent=String(err?.message||err)}finally{working=false;save.disabled=false;refresh.disabled=false;showLegacy.disabled=false}}
   async function fetchRecords(){const data=await journal.localGunner('learning_list');if(!current(e))return;records.replaceChildren();const summary=panel('Server records');summary.append(E('p',(data.counts.approved||0)+' approved · '+(data.counts.pending||0)+' pending · '+(data.counts.archived||0)+' archived'));records.append(summary);for(const row of data.records.filter(r=>tab==='journal'?['journal','objective'].includes(r.kind):!['journal','objective'].includes(r.kind))){const card=panel(row.kind.toUpperCase()+' · '+row.state);card.append(textBlock(row.text),E('small',new Date(row.created).toLocaleString()+' · '+row.source));if(row.state==='pending')card.append(button('Approve for learning',()=>void review(row.id,'approve'),true));if(row.state!=='archived')card.append(button('Archive / exclude',()=>void review(row.id,'archive')));records.append(card)}if(tab==='journal'){const log=panel('Development audit trail');for(const event of data.events.slice(0,20))log.append(E('p',new Date(event.created).toLocaleString()+' · '+event.action+' · '+event.record_id.slice(0,8)));records.append(log)}}
   function load(){return perform(fetchRecords)}function add(){return perform(async()=>{const text=input.value.trim();if(!text)throw Error('Enter an approved learning entry');await journal.localGunner('learning_add',{kind:kind.value,text});input.value='';await fetchRecords()})}function review(id,decision){return perform(async()=>{await journal.localGunner('learning_review',{id,decision});await fetchRecords()})}function loadLegacy(){return perform(async()=>{const data=await journal.localGunner('memory_list');if(!current(e))return;legacy.replaceChildren();if(!data.memories.length)legacy.append(E('p','No legacy memories returned.'));for(const m of data.memories){const card=panel('Unreviewed memory');card.append(textBlock(m.text),button('Import for review',()=>void perform(async()=>{await journal.localGunner('memory_import',{id:m.id});await fetchRecords()})));legacy.append(card)}})}
   void load()
  }
  function administration(){
   const e=epoch,header=panel('Gunner Administration Center'),content=E('section'),refresh=button('Refresh administration',()=>void load(),true);
   header.style.cssText='background:#080808;border:1px solid #333;border-radius:12px';
   header.append(E('p','Director-only management · Private server · No administrative shell access'),refresh);
   workspace.replaceChildren(header,content);
   let working=false;
   function section(title){const p=panel(title);p.style.cssText='background:#101010;border:1px solid #333;border-radius:10px;margin-top:12px';content.append(p);return p}
   function line(parent,label,value){const row=E('div');row.style.cssText='display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid #ffffff12;overflow-wrap:anywhere';row.append(E('span',label),E('strong',String(value??'Unavailable')));parent.append(row)}
   async function request(action,body={}){try{return {data:await journal.localGunner(action,body)}}catch(_){return {error:'Unavailable — check server deployment or authorization.'}}}
   async function load(){
    if(working||!current(e))return;working=true;refresh.disabled=true;content.replaceChildren(E('p','Loading server-reported administration data…'));status.textContent='Reading private server';
    try{
     const [policy,integrations,audit,learning,infra]=await Promise.all([request('policy_get'),request('integrations'),request('access_audit'),request('learning_list'),request('infrastructure_status')]);
     if(!current(e))return;content.replaceChildren();
     const overview=section('Identity & service overview'),access=policy.data?.access,identity=access?.identity;
     if(identity){line(overview,'Name',identity.name);line(overview,'Principal',identity.principal);line(overview,'Role',identity.role);line(overview,'Reports to',identity.reports_to);line(overview,'Policy version',access.version);line(overview,'Authorization',access.authentication)}else overview.append(E('p',policy.error||'Identity unavailable'));
     const system=section('Infrastructure & maintenance'),snap=infra.data?.status;
     if(snap){line(system,'Status',snap.state);line(system,'Measured at',snap.captured_at);line(system,'Available RAM',Number.isFinite(snap.memory?.MemAvailable_kib)?(snap.memory.MemAvailable_kib/1048576).toFixed(2)+' GiB':'Unavailable');line(system,'Available disk',Number.isFinite(snap.disk?.free)?(snap.disk.free/1073741824).toFixed(2)+' GiB':'Unavailable');for(const [name,v] of Object.entries(snap.services||{})){const stats=snap.resource_stats?.[name];line(system,name,[v.state,stats?.cpu,stats?.memory].filter(Boolean).join(' · '))}for(const [k,v] of Object.entries(snap.core_readiness||{}))line(system,k,v);for(const issue of snap.issues||[])system.append(E('p',issue));line(system,'Last SQLite backup',snap.latest_database_backup?.created_at||'None reported');line(system,'Backup integrity',snap.latest_database_backup?.integrity);line(system,'Backup scope','SQLite only; full recovery deferred')}else system.append(E('p',infra.error||'Infrastructure snapshot unavailable'));
     const permissions=section('Director permissions'),controls=new Set(policy.data?.controls||[]);
     if(Array.isArray(access?.capabilities)){for(const cap of access.capabilities){const row=E('div',null,'vostek-actions');row.style.cssText='display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 0;border-bottom:1px solid #ffffff12';const info=E('div');info.style.cssText='flex:1;min-width:160px;overflow-wrap:anywhere';info.append(E('strong',cap.key+' · '+cap.state),E('p',cap.scope||''));row.append(info);if(controls.has(cap.key)){const enabled=cap.owner_enabled!==false;const change=button(enabled?'Restrict':'Remove restriction',()=>void setPermission(cap.key,!enabled));row.append(change)}permissions.append(row)}}else permissions.append(E('p',policy.error||'Policy unavailable'));
     const apps=section('Corporate integrations');if(Array.isArray(integrations.data?.integrations)){for(const app of integrations.data.integrations){line(apps,app.name,app.state);apps.append(E('small',app.scope+' · No write access'))}}else apps.append(E('p',integrations.error||'Registry unavailable'));
     const knowledge=section('Memory & knowledge');if(learning.data?.counts){for(const [k,v] of Object.entries(learning.data.counts))line(knowledge,k,v);knowledge.append(button('Open Learning & Memory',()=>chooseTab('learning')))}else knowledge.append(E('p',learning.error||'Learning records unavailable'));
     const events=section('Access activity');if(Array.isArray(audit.data?.events)){if(!audit.data.events.length)events.append(E('p','No access events recorded.'));for(const event of audit.data.events.slice(0,30))line(events,event.operation+' · '+event.outcome,new Date(event.created).toLocaleString())}else events.append(E('p',audit.error||'Audit unavailable'));
     status.textContent='Administration data loaded. Unavailable sections are not assumed healthy.';
    }finally{working=false;refresh.disabled=false}
   }
   async function setPermission(operation,enabled){if(working||!current(e))return;if(!window.confirm((enabled?'Remove restriction from ':'Restrict ')+operation+'? Removing a restriction cannot activate an unconnected capability.'))return;working=true;refresh.disabled=true;try{await journal.localGunner('policy_set',{operation,enabled});if(current(e))status.textContent='Permission saved on private server'}catch(err){if(current(e))window.alert('Permission update not confirmed: '+String(err?.message||err).slice(0,180))}finally{working=false;refresh.disabled=false;if(current(e))void load()}}
   void load();
  }
  function chooseTab(next){stop();epoch++;tab=next;busy=false;ready=false;for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.tab===tab));if(tab==='chat')personalChat();else if(tab==='briefing')conversation();else if(tab==='administration')administration();else learning()}
  for(const [key,title] of [['chat','Personal Chat'],['briefing','Executive Briefing'],['learning','Learning & Memory'],['journal','Development Journal'],['administration','Administration']]){const b=button(title,()=>chooseTab(key));b.dataset.tab=key;nav.append(b)}chooseTab(gunnerEntryTab)
 }
 function dailyReportPage(){
  const hero=E('div',null,'vostek-hero');hero.append(E('div','VOSTEK / DAILY OPERATIONS','vostek-kicker'),E('h2','Daily Intelligence Report'),E('p','Owner-only server reports. Daily quotas adapt to recent recorded activity; days use UTC.'));const controls=E('div',null,'vostek-actions'),select=E('select'),refresh=E('button','Refresh server report','vostek-action'),status=E('p','Connecting to private VOSTEK…'),out=E('section');select.setAttribute('aria-label','Report date');refresh.type='button';controls.append(select,refresh,action('Ask Gunner for an executive decision','gunnerbriefing',true));hero.append(controls);page.append(hero,status,out);
  let reports=[];const current=()=>alive()&&active==='daily'&&out.isConnected;
  function draw(){if(!current())return;const report=reports.find(x=>x.day===select.value);if(!report)return;out.replaceChildren();const title=E('h3',report.day+' UTC · '+(report.state==='final'?'ARCHIVED':'TODAY / LIVE'),'vostek-section-title');out.append(title);const grid=E('div',null,'vostek-grid');for(const m of report.metrics){const b=E('div',null,'vostek-card'),progress=E('progress');progress.max=Math.max(1,m.target);progress.value=Math.min(m.target,m.completed);progress.setAttribute('aria-label',m.label);progress.style.width='100%';b.append(E('strong',m.label),E('h2',String(m.completed)+' / '+m.target),progress,E('small',m.completed>=m.target?'Target reached':'Target outstanding'));grid.append(b)}out.append(grid);for(const [label,lines] of [['Automated assessment',[report.assessment,report.assessmentMethod]],['Recommendations',report.recommendations],['Daily quote',[report.dailyQuote]],['Measurement limitations',report.limitations]]){const section=E('section',null,'vostek-hero');section.append(E('h3',label,'vostek-section-title'));for(const line of lines)section.append(E('p',line));out.append(section)}}
  async function load(){refresh.disabled=true;status.textContent='Connecting to private VOSTEK…';try{if(!journal?.dailyReports)throw Error('Daily report server connection unavailable');const data=await journal.dailyReports();if(!current())return;const previous=select.value;reports=[data.today,...data.history];select.replaceChildren();for(const r of reports){const o=E('option',r.day+(r.state==='live'?' · Today':' · Archived'));o.value=r.day;select.append(o)}if(reports.some(x=>x.day===previous))select.value=previous;status.textContent='Private server connected · tracking since '+data.today.trackingStarted+' UTC';draw()}catch(e){if(current()){status.textContent='Daily report unavailable: '+String(e?.message||e).slice(0,200);out.replaceChildren();select.replaceChildren()}}finally{refresh.disabled=false}}
  select.onchange=draw;refresh.onclick=()=>void load();void load();
 }
 function renderPage(s){
  clearKnowledgePreviews();page.replaceChildren();page.hidden=false;
  const stage=VOSTEK_STAGES.find(x=>x.id===s[0]);if(stage){stagePage(stage);return}
  if(s[0]==='executive'){localGunnerPage();return}
  if(s[0]==='daily'){dailyReportPage();return}
  if(s[0]==='knowledge'){knowledgePage();return}
  if(s[0]==='visualv2'){
   try{visualV2Page()}catch(e){page.replaceChildren(E('h2','Visual V2 Evaluation Lab'),E('p','Unable to open report lab: '+String(e?.message||e).slice(0,180)),action('Back to Command Center','overview',true))}
   return
  }
  const hero=E('div',null,'vostek-hero');hero.append(E('div',s[0]==='overview'?'VOSTEK / UNIFIED COMMAND CENTER':s[2]+' / DEVELOPMENT','vostek-kicker'),E('h2',s[0]==='overview'?'Knowledge. Evidence. Intelligence.':s[1]),E('p',s[6]));
  const actions=E('div',null,'vostek-actions');
  if(s[0]==='overview'){hero.append(E('p','Explore 15 stages and 90 capability panels. Stages 01–05 retain their existing V1 tools and staged functions; stages 06–13 are proposed archival research and infrastructure work; stages 14–15 cover archival garment classification integrity and release approval. No new service, live feed or measured accuracy is claimed. Start with the military knowledge foundation.'));actions.append(action('Start military knowledge foundation','knowledge',true),action('Open Intelligence Scanner','scanner'),action('Daily Intelligence Report','daily'),action('Gunner Executive Intelligence','executive',true))}
  else{hero.append(E('p','This section is reserved for the V3 integration. No live service, metrics or operations are available here yet.'));actions.append(action('Back to Command Center','overview',true),action('Open existing reference library','library'))}
  hero.append(actions);page.append(hero);if(s[0]==='overview')page.append(pipeline());
  if(s[0]==='overview'){
   page.append(E('h3','UNIFIED INTELLIGENCE PIPELINE','vostek-section-title'));const flow=E('div',null,'vostek-flow');['Acquire','Verify & annotate','Knowledge','Recognize','Calibrate','Review','Benchmark','Release'].forEach((v,i)=>{if(i)flow.append(E('span','→','vostek-arrow'));flow.append(E('span',v,'vostek-step'))});page.append(flow);
   for(const group of ['KNOWLEDGE & DATA','INTELLIGENCE','MODEL OPERATIONS']){page.append(E('h3',group,'vostek-section-title'));const grid=E('div',null,'vostek-grid');for(const section of SECTIONS.filter(x=>x[2]===group))grid.append(card(section));page.append(grid)}
  }else{
   page.append(E('h3','INTEGRATION REQUIREMENTS','vostek-section-title'));const requirements=E('div',null,'vostek-grid');for(const [label,detail] of [['Private access','Existing Level 7 authentication and owner authorization.'],['Verified evidence','Source provenance, reviewed inputs and actual measured results.'],['Production protection','Independent tests, resource limits and approval before release.']]){const b=E('div',null,'vostek-card');b.append(E('strong',label),E('small',detail));requirements.append(b)}page.append(requirements);
  }
 }
 function choose(key){
  const requestedGunnerTab=key==='gunnerbriefing'?'briefing':'chat';
  if(key==='gunnerlocal'||key==='gunnerbriefing')key='executive';
  if(disposed||!alive()||!modules||!sections.has(key))return;
  if(photoBusy||knowledgeSyncing){mobile.value=active;notify('Reference photo upload in progress.');return}
  if(active===key)return;
  const previous=activeModule();if(previous&&!previous.canLeave()){mobile.value=active;notify('An operation is active. Finish it or stop the scan before switching.');return}
  if(previous&&!previous.leave()){mobile.value=active;return}
  const s=sections.get(key);if(key==='executive')gunnerEntryTab=requestedGunnerTab;active=key;notify('');for(const [id,b] of buttons)b.setAttribute('aria-selected',String(id===key));mobile.value=key;
  body.setAttribute('data-layout',s[4]?'live':'overview');frame.setAttribute('data-layout',s[4]?'live':'overview');
  if(s[4]){page.hidden=true;page.replaceChildren();void modules[s[4]].open(s[5])}else{renderPage(s);if(key==='knowledge')void syncKnowledge()}
 }
 let lastGroup='';
 for(const s of SECTIONS){const [key,label,group,symbol,engine]=s;if(group!==lastGroup){tabs.append(E('div',group,'vostek-group'));lastGroup=group}const b=E('button',null,'vostek-tab');b.type='button';b.append(E('span',symbol,'vostek-tab-symbol'),E('span',label,'vostek-tab-name'),E('span',null,'vostek-tab-state'+(engine?' live':'')));b.setAttribute('aria-selected','false');b.onclick=()=>choose(key);buttons.set(key,b);tabs.append(b);const option=E('option',label);option.value=key;mobile.append(option)}
 mobile.onchange=()=>choose(mobile.value);
 function release(){clearKnowledgePreviews();previewCache.clear();const m=activeModule();if(m)m.leave();active=null;page.hidden=true;page.replaceChildren();notify('');setVisible(false)}
 function close(){if(photoBusy||knowledgeSyncing){notify('Reference photo upload in progress.');return false}const m=activeModule();if(m&&!m.canLeave()){notify('An operation is active. Finish it or stop the scan before closing.');return false}release();if(dialog.open)dialog.close();return true}
 const exit=E('button','×','vostek-close');exit.type='button';exit.setAttribute('aria-label','Close VOSTEK');exit.onclick=close;header.append(logo,name,status,mobile,exit);body.append(tabs,host);frame.append(header,notice,body,foot);dialog.append(css,frame);shadow.append(dialog);
 dialog.addEventListener('cancel',e=>{e.preventDefault();close()});dialog.addEventListener('close',()=>{if(!dialog.open&&!disposed)release()});
 return {host,attach(scanner,training){modules={scanner,training}},open(key='scanner'){if(disposed||!alive()||!modules)return;try{if(!dialog.open){dialog.showModal();setVisible(true)}choose(key)}catch(e){notify('VOSTEK could not open: '+String(e?.message||e).slice(0,160));if(!dialog.open)setVisible(false)}},close,dispose(){clearKnowledgePreviews();disposed=true;modules?.scanner.dispose();modules?.training.dispose();active=null;visible=false;if(dialog.open)dialog.close();dialog.remove()}};
}
