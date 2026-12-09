/* Local tab groups: organization only, not cookie isolation. No network requests. */
const groups=["Personal","Work","Media","Research"];
browser.browserAction.onClicked.addListener(()=>browser.sidebarAction.toggle());
async function read(){return (await browser.storage.local.get("tabGroups")).tabGroups||{}}
let queue=Promise.resolve();
browser.runtime.onMessage.addListener(msg=>{
 if(msg?.type!=="assign"||!groups.includes(msg.group)||!Number.isInteger(msg.tabId))return;
 const job=queue.then(async()=>{await browser.tabs.get(msg.tabId);const map=await read();map[msg.tabId]=msg.group;await browser.storage.local.set({tabGroups:map});return true});
 queue=job.catch(()=>{});return job;
});
browser.tabs.onRemoved.addListener(id=>{queue=queue.then(async()=>{const map=await read();delete map[id];await browser.storage.local.set({tabGroups:map})}).catch(()=>{})});
browser.runtime.onStartup.addListener(()=>browser.storage.local.remove("tabGroups"));
