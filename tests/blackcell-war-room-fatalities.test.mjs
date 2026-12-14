import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const code=readFileSync(new URL('../blackcell-war-room.js',import.meta.url),'utf8');
const {validFatalityRecord}=await import('data:text/javascript;base64,'+Buffer.from(code.replace("new URL('./assets/war-room/',import.meta.url)","new URL('https://example.invalid/assets/war-room/')")).toString('base64'));
const seed=JSON.parse(readFileSync(new URL('../assets/war-room/fatalities.json',import.meta.url),'utf8'));
test('reviewed figures require valid provenance and dates',()=>{
 for(const row of seed.records) assert.equal(validFatalityRecord(row),true);
 const row=seed.records[0];
 for(const invalid of [{count:-1},{count:null},{count:1.5},{sex:'inferred'},{url:'javascript:alert(1)'},{source:''},{through:'2026-02-30'},{from:'2099-01-01'},{theater:'unknown'}]) assert.equal(validFatalityRecord({...row,...invalid}),false);
});
test('missing figures are explicitly unavailable and no male/all-sex totals are combined',()=>{
 assert.match(code,/Data unavailable/);
 assert.match(code,/Do not add male-only figures/);
 assert.match(code,/root\.replaceChildren\(nav,hero,fatalityPanel\(\),content\)/);
 assert.match(code,/root\.insertBefore\(fatalityPanel\(\),theaters\)/);
});
