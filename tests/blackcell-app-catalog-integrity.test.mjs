import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const root=process.cwd(),read=name=>fs.readFileSync(path.join(root,name),"utf8");
const html=read("blackcell-os.html"),os=read("blackcell-os.js"),store=read("blackcell-app-store.js");
const links=source=>[...source.matchAll(/\bdata-url="([^"]+)"/g)].map(x=>x[1].replaceAll("&amp;","&")).concat(
 [...source.matchAll(/(?:\burl|["']url["'])\s*:\s*["']([^"']+)["']/g)].map(x=>x[1]));
test("Every configured desktop and optional app launch page exists",()=>{
 const targets=[...new Set([...links(html),...links(os)])];
 assert.ok(targets.length>=17,"Expected core and optional beta app URLs");
 for(const target of targets){
  if(/^https?:\/\//.test(target))continue;
  const route=decodeURIComponent(target.split("?")[0].split("#")[0]).replace(/^\.\//,"");
  assert.ok(route.endsWith(".html")&&fs.existsSync(path.join(root,route)),target+" has no deployable file");
 }
});
test("No duplicate core desktop tile IDs",()=>{
 const ids=[...html.matchAll(/<button\b[^>]*\bdata-app="([a-z][a-z0-9]+)"/g)].map(x=>x[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const id of ['administration','personalphotos','files','settings','store','photoledger','browser','chat'])assert.ok(ids.includes(id),id+' missing');
});
test("Retired Omega collection pages and alias stay absent from the app catalog and site",()=>{
 assert.match(os,/retiredAppIds=new Set\(\[[^\]]*"omega"/);assert.doesNotMatch(html,/<button\b[^>]*data-app="omega"/);
 assert.equal(fs.existsSync(path.join(root,"blackcell-the-hunt.html")),false);
 assert.equal(fs.existsSync(path.join(root,"blackcell-omega.html")),false);
});
test("App health audits are read-only, scoped and do not uninstall apps",()=>{
 assert.match(store,/Audit installed apps/);
 assert.match(store,/method:'HEAD'/);
 assert.match(store,/credentials:'same-origin'/);
 assert.match(store,/No apps, account records or media were changed/);
 assert.match(store,/Never automatically uninstall/);
});
test("Only exact unreferenced duplicate test page was retired",()=>{
 assert.ok(fs.existsSync(path.join(root,"site-update-test.html")));
 assert.equal(fs.existsSync(path.join(root,"site-update-test-v2.html")),false);
});

test("Legacy shared Dominion is not an installable desktop app",()=>{
 assert.doesNotMatch(html,/data-(?:app|open)="(?:forces|worlduniform)"/);
 assert.equal(fs.existsSync(path.join(root,"uniform-world.html")),false);
});

test("Retired development suite is absent; retained apps have dedicated entries",()=>{
 assert.equal(fs.existsSync(path.join(root,"blackcell-os-app-suite.html")),false);
 assert.doesNotMatch(os,/blackcell-os-app-suite\.html/);
 for(const page of ["blackcell-calendar.html","blackcell-gunner.html","blackcell-creative-studio.html"])assert.ok(fs.existsSync(path.join(root,page)),page);
 assert.match(read("blackcell-retained-app-runtime.js"),/const renderers=\{calendar:renderCalendar,gunner:renderGunner,creativestudio:renderCreative\}/);
});

test("Retired Utilities suite and launch targets are absent",()=>{
 assert.equal(fs.existsSync(path.join(root,"blackcell-os-utilities.html")),false);
 assert.doesNotMatch(os,/blackcell-os-utilities\.html/);
});

test("Calendar links are safe, clickable and preserve saved note text",async()=>{
 const {runInNewContext}=await import("node:vm");
 const source=read("blackcell-retained-app-runtime.js");
 const helper=source.split("// BEGIN CALENDAR LINK RENDERING\n")[1].split("// END CALENDAR LINK RENDERING")[0];
 const node=(tag,cls,text)=>({tag,cls,text,children:[],append(...children){this.children.push(...children)}});
 const ctx={URL,node,document:{createTextNode:text=>({text})}};
 runInNewContext(helper+";this.parts=calendarLinkParts;this.render=calendarLinkedText;",ctx);
 const input="Meeting (https://example.com/a_(b)?x=1&y=2).\nwww.example.org and <script>alert(1)</script>";
 const parts=ctx.parts(input);
 assert.equal(parts.map(p=>p.text).join(""),input);
 assert.equal(parts.filter(p=>p.href).length,2);
 assert.equal(parts.find(p=>p.href).href,"https://example.com/a_(b)?x=1&y=2");
 assert.equal(parts.filter(p=>p.href)[1].href,"https://www.example.org/");
 for(const unsafe of ["javascript:alert(1)","data:text/html,hello","https://user:pass@example.com","https://","javascript:https://example.org"])assert.equal(ctx.parts(unsafe).filter(p=>p.href).length,0,unsafe);
 const rendered=ctx.render(input);
 const links=rendered.children.filter(p=>p.tag==="a");
 assert.equal(links.length,2);
 for(const a of links){assert.equal(a.target,"_blank");assert.equal(a.rel,"noopener noreferrer")}
 assert.ok(rendered.children.some(p=>p.text?.includes("<script>")));
 assert.match(source,/calendarLinkedText\(selected\.details\)/);
 assert.match(source,/calendarLinkedText\("Location: "\+selected\.location\)/);
 assert.match(source,/calendarEditorLinks\(where\.input,detail\.input\)/);
});

test("Shared OS link renderer keeps text intact and rejects unsafe URLs",async()=>{
 const {runInNewContext}=await import("node:vm");
 const context={URL};runInNewContext(read("blackcell-links.js"),context);
 const api=context.BLACKCELL_LINKS;
 const input="Meet https://example.com/a_(b)?a=1&b=2. <img src=x onerror=alert(1)> www.example.org";
 assert.equal(api.parts(input).map(p=>p.text).join(""),input);
 assert.equal(api.parts(input).filter(p=>p.href).length,2);
 const html=api.html(input);
 assert.match(html,/target="_blank" rel="noopener noreferrer"/);
 assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img/);
 assert.match(html,/a=1&amp;b=2/);
 for(const value of ["javascript:alert(1)","data:text/html,x","https://user:pass@example.com","javascript:https://example.org"])assert.equal(api.parts(value).filter(p=>p.href).length,0);
 const doc={createTextNode:text=>({textContent:text}),createElement:tag=>({tag,addEventListener(){}})};
 const el={ownerDocument:doc,childElementCount:0,textContent:input,replaceChildren(...children){this.children=children}};
 assert.equal(api.render(el),el);
 assert.equal(el.children.filter(p=>p.tag==="a").length,2);
 assert.equal(el.children.map(p=>p.textContent).join(""),input);
});

test("OS link renderer is loaded before text views and leaves input values intact",()=>{
 for(const page of ["blackcell-calendar.html","blackcell-mail.html","blackcell-gunner.html","blackcell-creative-studio.html","corporate-chat.html","private-photo-ledger.html","corporate-network.html","blackcell-community.html"]){
  assert.match(read(page),/<script src="blackcell-links\.js\?v=1"><\/script>/,page);
  assert.match(read(page),/blackcell-links\.css\?v=1/,page);
 }
 for(const file of ["corporate-chat.js","corporate-chat-popout-actions.js","blackcell-chat-groups.js","private-photo-ledger.js","private-photo-ledger-simple-sender.js","private-photo-ledger-groups.js","corporate-network.js","corporate-network-videos.js","blackcell-mail.js"])assert.match(read(file),/BLACKCELL_LINKS\.render\(/,file);
 assert.match(read("blackcell-community.html"),/BLACKCELL_LINKS\.html\(/);
 assert.match(read("blackcell-mail.js"),/\.value=m\.body\|\|''/);
});

test("Dedicated Race Control shares existing competition records without exposing guest secrets",()=>{
 const page=read("race/control/index.html"),source=read("blackcell-retained-app-runtime.js"),guest=read("race/index.html");
 assert.match(page,/data-bc-race-owner="true"/);
 assert.match(page,/\/blackcell-retained-app-runtime\.js\?/);
 assert.match(source,/auth\.member\?\.role!=="owner"\|\|Number\(auth\.member\?\.clearance_level\)!==7/);
 assert.match(source,/if\(raceOwner&&ready&&!disposed\)await openChallenge\(\)/);
 assert.match(source,/if\(raceOwner\)dialog\.show\(\);else dialog\.showModal\(\)/);
 assert.match(source,/db\.from\("blackcell_work_challenge"\)/);
 assert.match(guest,/token=location\.hash\.slice\(1\)/);
 assert.match(guest,/if\(!token\)\$\("raceOwnerEntrance"\)\.hidden=false/);
 // Race invitations are also served from race.blackcellcorp.com; owner controls must route to the corporate origin.
 assert.match(guest,/href="https:\/\/blackcellcorp\.com\/race\/control\/"/);
 assert.doesNotMatch(guest,/href="\/race\/control\/"/);
 assert.equal(read("work-challenge.html"),guest,"Legacy invitation path stays identical");
});


test("Retired social routes cannot reopen Profile or Pulse; media and authorized cleanup remain",()=>{
 const dash=read("blackcell-global-uniform-dashboard.js"),network=read("corporate-network.js"),theme=read("corporate-network.html"),chat=read("corporate-chat.js"),sql=read("ops/dominion-profile-references.sql");
 assert.doesNotMatch(dash,/openDominionProfile|saveProfileReference|profileFrame/);
 assert.ok(dash.includes("Clear retired profile references"));
 assert.ok(dash.includes(".delete().eq('user_id',userId)"));
 assert.ok(dash.includes("check.count!==0"));
 assert.ok(network.includes("if(!['videos','photos'].includes(view))view='videos'"));
 assert.ok(network.includes("if(retiredDominionProfile)"));
 assert.ok(network.includes("const auth=await corporateAuthorize(client)"));
 assert.ok(network.includes("if(!verified)throw Error("));
 assert.ok(theme.includes('id="bc-social-retired"'));
 assert.doesNotMatch(theme,/<button[^>]*data-view="(?:profile|pulse|discover)"/);
 assert.doesNotMatch(chat,/popoutProfile/);
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/revoke all on table public\.corp_dominion_profile_refs from public, anon, authenticated/i);
 assert.match(sql,/for all to authenticated/i);
 assert.doesNotMatch(sql,/grant[^;]+to anon/i);
 assert.doesNotMatch(sql,/security definer/i);
});


test("Native Dominion dossier uses a separate authenticated route and fresh private storage",()=>{
 const dash=read("blackcell-global-uniform-dashboard.js"),dossier=read("blackcell-dominion-dossier.js"),sql=read("ops/dominion-dossier-v2.sql");
 assert.match(dash,/DOMINION-NATIVE-DOSSIER-20261216/);
 assert.ok(dash.includes("mode='dossier'"));
 assert.ok(dash.includes("Open My Profile"));
 assert.ok(dash.includes("if(mode==='dossier'){renderNativeDossier(d);return}"));
 assert.doesNotMatch(dossier,/corporate-network\.html|corp_social_profiles|createElement\(['"]iframe/);
 assert.match(dossier,/corp_dominion_dossiers_v2/);
 assert.match(dossier,/corp_dominion_dossier_refs_v2/);
 assert.ok(dossier.includes("a.data?.user?.id!==userId"));
 assert.ok(dossier.includes("eq('user_id',userId)"));
 assert.match(sql,/alter table public\.corp_dominion_dossiers_v2 enable row level security/i);
 assert.match(sql,/alter table public\.corp_dominion_dossier_refs_v2 enable row level security/i);
 assert.equal((sql.match(/\(select auth\.uid\(\)\)=user_id/g)||[]).length,4);
 assert.doesNotMatch(sql,/grant[^;]+to anon|security definer/i);
});


test("Tactical Messaging is native, isolated from iMessage, and uses verified Dominion-only storage",()=>{
 const dash=read("blackcell-global-uniform-dashboard.js"),dock=read("blackcell-dominion-tactical-chat.js"),chat=read("corporate-chat.js"),sql=read("ops/dominion-tactical-messaging.sql");
 assert.ok(dash.includes("mountDominionTacticalChat({root,shadow:sh,header:headerSearch,client,userId"));
 assert.match(dash,/tacticalChat\?\.dispose\(\)/);
 assert.doesNotMatch(dock,/iframe|corporate-chat\.html|corp_chat_messages|corp_chat_peers/);
 assert.match(dock,/corp_dominion_comms_members/);
 assert.match(dock,/corp_dominion_comms_messages/);
 assert.match(dock,/corp_dominion_comms_blocks/);
 assert.match(dock,/corp_employee_code_status/);
 assert.match(dock,/corp_code_status/);
 assert.ok(dock.includes("w>=1150"));
 assert.ok(dock.includes("if(!allowed())hide(true)"));
 assert.ok(dock.includes("archive-team"));
 assert.match(chat,/corp_chat_messages/);
 assert.doesNotMatch(chat,/tacticalComms|corp_dominion_comms_messages/);
 for(const name of ["members","messages","blocks"])assert.ok(sql.includes("alter table public.corp_dominion_comms_"+name+" enable row level security"));
 assert.match(sql,/sender_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/recipient_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/grant insert\(sender_id,recipient_id,channel,body\),update\(read_at\)/);
 assert.match(sql,/dominion_comms_private\.can_direct\(recipient_id\)/);
 assert.match(sql,/security definer set search_path=''/i);
 assert.doesNotMatch(sql,/grant[^;]+to anon/i);
});


test("Tactical Messaging reference design uses actual members and functional empty states",()=>{
 const dock=read("blackcell-dominion-tactical-chat.js");
 assert.match(dock,/ud-comms-radar/);
 assert.match(dock,/NO OTHER PARTICIPANTS YET/);
 assert.match(dock,/COPY INVITATION/);
 assert.match(dock,/navigator\.clipboard\.writeText/);
 assert.match(dock,/Search rooms & channels/);
 assert.match(dock,/ud-comms-thread-identity/);
 assert.match(dock,/ud-comms-message-content/);
 assert.match(dock,/ud-comms-idle-compose/);
 assert.doesNotMatch(dock,/corporate-chat\.html|corp_chat_messages|@vostok_reaper|@kestrel_09/);
});


test("Command dossier dashboard derives analytics from actual archive records",()=>{
 const d=read("blackcell-dominion-dossier.js");
 assert.match(d,/DOMINION-COMMAND-DOSSIER-20261216/);
 assert.match(d,/Intel contributions by country/);
 assert.match(d,/Metadata completeness, not AI accuracy/);
 assert.match(d,/Contribution activity heatmap/);
 assert.match(d,/Archive badges & milestones/);
 assert.match(d,/RECENT ARCHIVE ACTIVITY/);
 assert.match(d,/CREATE NEW COLLECTION/);
 assert.match(d,/Filter by branch/);
 assert.match(d,/Privacy & audit/);
 assert.doesNotMatch(d,/98\.4%|#48 Global|8,420/);
});
