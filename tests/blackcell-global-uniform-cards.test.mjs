import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const dash=readFileSync('blackcell-global-uniform-dashboard.js','utf8');
test('Global Force category artwork uses existing HD portraits and safe top framing',()=>{
 const art=JSON.parse(dash.match(/^const ART=(.*);$/m)[1]);
 assert.equal(Object.keys(art).length,6);
 for(const path of Object.values(art)){
  assert.ok(existsSync('assets/maf/'+path));
  const b=readFileSync('assets/maf/'+path);
  assert.ok(b.readUInt32BE(16)>=1024 && b.readUInt32BE(20)>=1024);
 }
 assert.match(dash,/background-position:50% 0%/);
 assert.doesNotMatch(dash,/queueCategoryCovers|clearCategoryCovers/);
 assert.match(readFileSync('blackcell-os.js','utf8'),/global-uniform-dashboard\.js\?v=20261214-warroom-dominion60-organization-flags/);
});

test('Home banner uses one shared scene and a permanent responsive composition',()=>{
 assert.match(dash,/welcome\.append\(scene\)/);
 assert.match(dash,/assets\/war-room\/hero-hd\.webp/);
 assert.ok(existsSync('assets/war-room/hero-hd.webp'));
 assert.match(dash,/aspect-ratio:1722 \/ 584/);
 assert.match(dash,/minmax\(242px,23%\)/);
 assert.match(dash,/align-self:start;margin:20px/);
 assert.doesNotMatch(dash,/installDominionBannerLayout|ud2-layout-controls|ud2-resize|--ud-banner-height|--ud-desk-width|data-cinematic=true/);
 assert.doesNotMatch(dash,/bc\.uniform-dominion\.banner-layout/);
 assert.match(dash,/backdrop-filter:blur\(10px\)/);
});

test('Compact cinematic overlays retain live metrics and use approved asset slot',()=>{
 assert.match(dash,/7719087d-d011-4628-9431-c3a159fecab5\.png/);
 assert.ok(existsSync('7719087d-d011-4628-9431-c3a159fecab5.png'));
 assert.match(dash,/margin:20px 12px 12px 6px/);
 assert.match(dash,/font-size:clamp\(28px,2\.85cqw,46px\)/);
 assert.match(dash,/min-height:48px;min-width:0/);
 assert.match(dash,/catalogComplete\?totals\[node\.dataset\.ud2Metric\]/);
});

test('Home editorial block anchors to the upper left',()=>{
 assert.match(dash,/\.ud2-feature\{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start\}/);
 assert.match(dash,/\.ud2-copy\{align-self:flex-start;margin:0 auto 0 0;/);
});


test('Compact import sheet retains all import methods and touch-friendly actions',()=>{
 assert.match(dash,/#importDialog\{width:min\(570px,calc\(100vw - 28px\)\)/);
 assert.match(dash,/\.ud-drop-zone\{min-height:132px/);
 assert.match(dash,/\.ud-import-surface\{gap:9px/);
 assert.match(dash,/Drag & Drop Files Here/);
 assert.match(dash,/Import a folder/);
 assert.match(dash,/Originals only/);
 assert.match(dash,/@media\(pointer:coarse\)\{#importDialog/);
 assert.match(readFileSync('blackcell-os.html','utf8'),/dominion=20261214-warroom-dominion60-organization-flags/);
});


test('Banner uses a single-line heading and subtitle with a concise description',()=>{
 assert.match(dash,/headline\.append\(el\('span','Uniform Dominion'\)\)/);
 assert.match(dash,/Explore global forces, organizations, and uniform history\./);
 assert.doesNotMatch(dash,/A comprehensive military and service uniform archive/);
 assert.match(dash,/font-size:clamp\(13px,9cqw,31px\);font-weight:800;letter-spacing:-\.015em;white-space:nowrap/);
 assert.match(dash,/align-items:center;gap:7px;font-family:Arial/);
 assert.match(dash,/h2 span:first-child:before\{content:none;display:none\}/);
 assert.match(dash,/\.ud-ref-subtitle\{width:max-content;max-width:100%;white-space:nowrap/);
 assert.match(dash,/-webkit-line-clamp:2;overflow:hidden/);
});


test('Global Command shows one photo watchlist and no embedded atlas',()=>{
 const war=readFileSync('blackcell-war-room.js','utf8');
 assert.equal((war.match(/'Conflict watchlist'/g)||[]).length,1);
 assert.match(war,/root\.replaceChildren\(command,featured,theaters,side,researchPanel,reports\)/);
 assert.match(war,/pageMode==='theater'&&drawerKind==='atlas'/);
 assert.match(war,/Filter conflict region/);
 assert.match(war,/SELECT CONFLICT/);
 assert.doesNotMatch(war,/BLACKCELL Global Conflict Atlas|middle\.append\(mapPanel,listPanel\)/);
});


test('Watchlist updates the global dashboard without entering a theater',()=>{
 const war=readFileSync('blackcell-war-room.js','utf8');
 assert.match(war,/const select=w=>\{if\(pageMode!=='global'\)return;/);
 assert.match(war,/selected=w;selections\[scope\]=w;drawerKind=null;paint\(\)/);
 assert.match(war,/btn\('ENTER THEATER COMMAND →',\(\)=>openTheater\(selected\)/);
 assert.match(war,/const items=reportsFor\(selected\)\.slice\(0,15\)/);
 assert.match(war,/const scoped=countryResearch\(selected\),stats=/);
 assert.match(war,/el\('span',selected.title,'wr-featured-title'\)/);
 assert.doesNotMatch(war,/const select=w=>openTheater\(w\)|featuredConflict=WATCH.find/);
});


test('Banner has no visible artwork caption; provenance remains in Data Sources',()=>{
 const war=readFileSync('blackcell-war-room.js','utf8');
 assert.doesNotMatch(war,/featured\.append\(el\('span','AI-generated illustration','wr-disclaimer'\)\)/);
 assert.match(war,/Artwork is AI-generated for illustration, not documentary photography/);
});


test('Ukraine watchlist uses the new HD asset with a fresh cache key',()=>{
 const war=readFileSync('blackcell-war-room.js','utf8');
 assert.match(war,/20261214-hd2/);
 assert.ok(existsSync('assets/war-room/ukraine.webp'));
});


test('Israel–Palestine has independent banner and watchlist artwork with fallback',()=>{
 const war=readFileSync('blackcell-war-room.js','utf8');
 assert.match(war,/art:'israel-palestine-banner\.webp\?v=20261214-hd1'/);
 assert.match(war,/cardArt:'israel-palestine-card\.webp\?v=20261214-hd1'/);
 assert.match(war,/fallbackArt:'israel-palestine\.webp'/);
 assert.match(war,/heroIsHD\(selected\)/);
});


test('Sudan uses independent HD banner and watchlist artwork with fallback',()=>{
 const war=readFileSync('blackcell-war-room.js','utf8');
 assert.match(war,/art:'sudan-banner\.webp\?v=20261214-hd1'/);
 assert.match(war,/cardArt:'sudan-card\.webp\?v=20261214-hd1'/);
 assert.match(war,/fallbackArt:'sudan\.webp'/);
 assert.match(war,/heroIsHD=w=>\['ukraine','israel-palestine','sudan','drc','yemen'\]/);
});


test('War Room and Conflict Monitor have separate watchlists and navigation',()=>{
 const war=readFileSync('blackcell-war-room.js','utf8');
 assert.match(war,/armedTypes=new Set\(\['Interstate war','Armed conflict'\]\)/);
 assert.match(war,/monitorTypes=new Set\(\['Civil war','Territorial dispute','Criminal violence'\]\)/);
 assert.match(war,/scopedWatch\(\)\.filter\(matches\)/);
 assert.match(war,/Filter conflict category/);
 assert.match(war,/BACK TO CONFLICT MONITOR/);
 assert.match(dash,/\['warroom','War Room'\],\['conflictmonitor','Conflict Monitor'\]/);
});

test('DR Congo has separate HD artwork',()=>{const war=readFileSync('blackcell-war-room.js','utf8');assert.match(war,/art:'drc-banner\.webp/);assert.match(war,/cardArt:'drc-card\.webp/);assert.match(war,/fallbackArt:'drc\.webp'/);});


test('DR Congo and Yemen use installed independent HD WebP artwork',()=>{
 const war=readFileSync('blackcell-war-room.js','utf8');
 assert.match(war,/art:'yemen-banner\.webp\?v=20261214-hd1'/);
 assert.match(war,/cardArt:'yemen-card\.webp\?v=20261214-hd1'/);
 assert.match(war,/\['ukraine','israel-palestine','sudan','myanmar','drc','yemen'\]\.includes\(w.id\)/);
 for(const name of ['drc-banner','drc-card','yemen-banner','yemen-card']){
  const b=readFileSync('assets/war-room/'+name+'.webp');
  assert.equal(b.toString('ascii',0,4),'RIFF');
  assert.equal(b.toString('ascii',8,12),'WEBP');
 }
});


test('Uniform Dominion has no Collections page or navigation shortcut',()=>{
 assert.doesNotMatch(dash,/mode==='collections'|\['collections','Collections'\]|data-nav=\\?"collections/);
 assert.doesNotMatch(readFileSync('blackcell-war-room.js','utf8'),/\['Collections','collections'\]/);
});


test('Photos browsing and size controls share one toolbar',()=>{
 assert.match(dash,/function photoBrowseToolbar\(controls\)/);
 assert.match(dash,/bar\.append\(filters,controls\)/);
 assert.match(dash,/if\(mode==='photos'\)controls=photoBrowseToolbar\(controls\)/);
 assert.doesNotMatch(dash,/g\.append\(photoBrowseToolbar\(\)\)/);
});


test('Video Channel restores grid, watch later, history and private playback',()=>{
 assert.doesNotMatch(dash,/function renderCinemaFeature/); assert.match(dash,/function videoSaveButton/); assert.match(dash,/function rememberVideoChannelVisit/);
 assert.match(dash,/function renderCinemaContinue/);
 assert.match(dash,/trackCinemaProgress\(n,r,current\)/);
 assert.match(dash,/setMode\(false\)/);
 assert.match(dash,/\['videos','Video'\]/);
 assert.match(dash,/openPrivateStream\(r,current\)/);
});


test('Desktop navigation can be hidden and reopened without changing the route',()=>{
 assert.match(dash,/setSidebarCollapsed\(!sidebarCollapsed\)/);
 assert.match(dash,/data-sidebar-collapsed=true/);
 assert.match(dash,/sidebarToggle\.setAttribute\('aria-expanded',String\(!sidebarCollapsed\)\)/);
 assert.match(dash,/localStorage\.setItem\(sidebarPreference,String\(sidebarCollapsed\)\)/);
 assert.match(dash,/grid-template-columns:minmax\(0,1fr\)!important/);
});


test('Video Channel retains the desktop archive rail and separate video navigation',()=>{
 assert.match(dash,/dataset\.videoWide=String\(w>850\)/);
 assert.match(dash,/sidebar-collapsed\.v2\./);
 assert.match(dash,/\[data-video-wide=true\]\[data-sidebar-collapsed=false\]:not\(\.ud-is-watching\)>\.sidebar\{display:block!important/);
 assert.match(dash,/DOMINION-VIDEO-LAYOUT-20261216-2/);
 assert.match(dash,/heading\.before\(videoMenu,videoLogo\)/);
 assert.match(dash,/setVideoNavCollapsed\(!videoNavCollapsed\)/);
 assert.match(dash,/Recommended for you/);
 assert.match(dash,/function renderVideoLatest/);
 assert.match(dash,/DOMINION-VIDEO-RAIL-20261216/);
 assert.match(dash,/\[data-view=videos\]\[data-experience=owner\]:not\(\.ud-is-watching\):not\(\[data-sidebar-collapsed=true\]\)>\.sidebar\{display:block!important/);
 assert.match(dash,/\[data-view=videos\]\[data-experience=user\]:not\(\.ud-is-watching\)>\.sidebar\{display:none!important/);
 assert.match(dash,/\[data-experience=owner\] \.ud-video-nav\{position:static;height:auto;min-height:0;display:flex;flex-direction:row/);
 assert.match(dash,/if\(!userPreview\(\)&&videoManage\)d\.append\(sortToolbar\(matches\)\)/);
 assert.match(dash,/openPrivateStream\(r,current\)/);
});


test('Country archive displays actual counts and supports region, alphabetical and empty filters',()=>{
 assert.match(dash,/function renderCountryArchive/);
 assert.match(dash,/if\(mode==='countries'\)\{renderCountryArchive\(d,q\);return\}/);
 assert.match(dash,/Hide empty collections/);
 assert.match(dash,/countryArchiveRegionByCode\.get\(code\)/);
 assert.match(dash,/countryArchiveLetter\.toLowerCase\(\)/);
 assert.match(dash,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(dash,/openCountrySelector\(code\)/);
 const codes=dash.match(/const codes='([A-Z ]+)'\.split/)[1].split(' ');
 const regions=JSON.parse(dash.match(/const countryArchiveRegions=Object\.freeze\((\{[^\n]+\})\)/)[1]);
 const assigned=Object.values(regions).flatMap(s=>s.split(' '));
 assert.equal(codes.length,249);
 assert.equal(new Set(assigned).size,249);
 assert.deepEqual(assigned.sort(),codes.sort());
});


test('Uniform Dominion has no inactive Military MAN Training navigation',()=>{
 assert.doesNotMatch(dash,/Military MAN Training|data-nav=\\?"militarytraining|launchTraining/);
 assert.match(dash,/VOSTEK Intelligence/);
});

test('Organization and branch cards reuse Knowledge Core service flags',()=>{
 assert.match(dash,/knowledgeBranchFlag\(c,b\)/);
 assert.match(dash,/branch-service-flag/);
 assert.match(dash,/mark=emblem\(r\.country,r\.category,r\.branch\)/);
});
