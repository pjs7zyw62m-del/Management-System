import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
test('Production group uses actual authorized signaling, not a simulation',()=>{
 const js=read('private-photo-ledger-group-live.js'),group=read('private-photo-ledger-groups.js'),sql=read('database/redline-live-group.sql');
 assert.match(group,/mountRedlineGroupLive\(\{db,roomId:id/);assert.match(js,/navigator\.mediaDevices\.getUserMedia/);
 assert.match(js,/direction:'recvonly'/);assert.match(js,/isOwner\|\|!alive\(\)\|\|publishing\|\|local/);
 assert.match(js,/getTracks\(\)\.forEach\(t=>t.stop\(\)\)/);assert.match(js,/blackcell-redline-live-turn/);
 assert.match(sql,/auth\.sessions/);assert.match(sql,/photo_ledger_verified/);assert.match(sql,/publisher_session=sid and s\.publisher_device=p_device/);assert.match(sql,/where s\.room_id=p_room and \(owner or s\.publisher=u\)/);
 assert.match(sql,/>=4 then raise exception 'Four webcam slots/);assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on redline_group_private.streams/);
});
test('Photo panel preserves separate private ledger authorization and paid timers',()=>{
 const group=read('private-photo-ledger-groups.js'),core=read('private-photo-ledger.js'),sql=read('database/redline-live-group-photo-counts.sql');
 assert.match(group,/\(!isOwner&&!member.mine\)/);assert.match(group,/corp_private_photo_rooms/);assert.match(group,/corp_redline_room_payment_status/);assert.match(group,/rdGroupEmbed/);
 assert.match(core,/BLACKCELL_REDLINE_GROUP_SAFE_CLOSE/);assert.match(core,/Stop the paid photo timer before switching/);
 assert.match(sql,/'pending',case when \(owner or m.user_id=u\)/);assert.match(sql,/redline_photo_removals/);
});
test('Device layout, free webcam, and host visibility are integrated',()=>{
 const js=read('private-photo-ledger-group-live.js'),css=read('private-photo-ledger-groups.css'),os=read('blackcell-os.js');
 assert.match(js,/FREE · No webcam charges/);assert.match(js,/blackcell-redline-visibility/);assert.match(os,/baseId==='chat'\|\|id==='photoledger'/);assert.match(os,/blackcell-redline-visibility/);
 assert.match(css,/@media\(max-width:1050px\)/);assert.match(css,/@media\(max-width:700px\)/);
});

test('Owner-only confirmed deletion does not modify individual photo ledgers',()=>{const sql=read('database/redline-group-delete.sql'),js=read('private-photo-ledger-groups.js');assert.match(sql,/r.owner_id=u/);assert.match(sql,/auth.sessions/);assert.match(sql,/Stop all group webcams/);assert.match(sql,/delete from redline_group_private.rooms/);assert.doesNotMatch(sql,/delete from public\./);assert.match(js,/if\(isOwner\)\{const del=button\('Delete group'/);assert.match(js,/confirm\('Permanently delete/);assert.match(js,/corp_redline_group_delete/)});

test('Shared recorded tips are private, confirmed, idempotent and not paid transactions',()=>{const js=read('private-photo-ledger-group-live.js'),sql=read('database/redline-group-tip-records.sql');assert.match(js,/button\('Tip',/);assert.match(js,/Confirm '\+formatTip/);assert.match(js,/corp_redline_group_tips/);assert.match(js,/p_request:reviewed.id/);assert.match(js,/Recorded tips/);assert.doesNotMatch(js,/Test tip|testTips/);assert.match(sql,/auth.sessions/);assert.match(sql,/if not owner then/);assert.match(sql,/owner or t.recipient_id=u or t.visibility='group'/);assert.match(sql,/old.amount_cents<>p_cents/);assert.match(sql,/recorded_unpaid/);assert.match(sql,/enable row level security/);assert.doesNotMatch(sql,/insert into public\./)});

test('Camera-first group layout expands photos on demand without changing chat width',()=>{const css=read('private-photo-ledger-groups.css'),js=read('private-photo-ledger-group-live.js'),group=read('private-photo-ledger-groups.js');assert.match(css,/grid-template-columns:minmax\(0,2\.30fr\) minmax\(145px,\.70fr\) minmax\(230px,1fr\)/);assert.match(css,/grid-template-columns:minmax\(0,1\.60fr\) minmax\(0,1\.40fr\) minmax\(230px,1fr\)/);assert.match(css,/\.rg-photo-host:empty/);assert.match(css,/\.rg-camera-stage .rg-live-video\{position:absolute;inset:0;width:100%;height:100%/);assert.match(js,/stage\.append\(video,caption\)/);assert.match(js,/grid\.dataset\.cameraCount/);assert.match(group,/workspace\.dataset\.photoOpen='true'/);assert.match(group,/workspace\.dataset\.photoOpen='false'/)});

test('Group photo review opens existing authenticated pricing controls and accepted history',()=>{const group=read('private-photo-ledger-groups.js'),receiver=read('private-photo-ledger-receiver.js'),css=read('private-photo-ledger-groups.css');assert.match(group,/button\('Review next photo'/);assert.match(group,/button\('Priced Photos'/);assert.match(group,/BLACKCELL_REDLINE_GROUP_OPEN_PHOTOS/);assert.match(group,/rdGroupPhotoView/);assert.match(receiver,/current.roomId!==expectedRoom/);assert.match(receiver,/expectedRoom!==groupParams.get\('room'\)/);assert.match(receiver,/if\(!current\?\.isOwner/);assert.match(receiver,/pricedOnly\?'priced':'all'/);assert.match(receiver,/historyStatus='accepted'/);assert.match(receiver,/if\(!groupEmbed\)\{senderGallery/);assert.match(css,/rr-group-photo-embed/);assert.match(group,/await safePhotoClose\(\)/)});

test('Sender broadcast canvas keeps existing private photo upload and history in the group',()=>{const group=read('private-photo-ledger-groups.js'),sender=read('private-photo-ledger-simple-sender.js'),live=read('private-photo-ledger-group-live.js'),css=read('private-photo-ledger-groups.css');assert.match(group,/if\(!isOwner\)dialog.classList.add\('rg-sender-room'\)/);assert.match(group,/roster.find\(m=>m.mine&&validId\(m.room_id\)\)/);assert.match(group,/BLACKCELL_REDLINE_GROUP_SENDER_VIEW/);assert.match(sender,/snap.roomId!==expectedRoom/);assert.match(sender,/expectedRoom!==groupSenderParams.get\('room'\)/);assert.match(sender,/switchTab\(mode\)/);assert.match(live,/getAudioTracks/);assert.match(live,/ownerConnected/);assert.match(css,/\.rg-sender-room \.rg-chat-column\{position:absolute/);assert.match(css,/\.rg-sender-room \.rg-live-workspace\[data-photo-open=true\]/);assert.match(group,/if\(photoBusy\|\|!await safePhotoClose\(\)\)return/)});
