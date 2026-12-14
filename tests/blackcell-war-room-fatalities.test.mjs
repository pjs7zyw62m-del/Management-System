import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const code=readFileSync(new URL('../blackcell-war-room.js',import.meta.url),'utf8');
const {validFatalityRecord,fatalityCountries}=await import('data:text/javascript;base64,'+Buffer.from(code.replace("new URL('./assets/war-room/',import.meta.url)","new URL('https://example.invalid/assets/war-room/')")).toString('base64'));
const seed=JSON.parse(readFileSync(new URL('../assets/war-room/fatalities.json',import.meta.url),'utf8'));
test('reviewed figures require valid provenance and dates',()=>{
 for(const row of seed.records) assert.equal(validFatalityRecord(row),true);
 const row=seed.records[0];
 for(const invalid of [{count:-1},{count:null},{count:1.5},{sex:'inferred'},{url:'javascript:alert(1)'},{source:''},{through:'2026-02-30'},{from:'2099-01-01'},{theater:'unknown'},{countryCode:'XX'},{countryBasis:'inferred'}]) assert.equal(validFatalityRecord({...row,...invalid}),false);
});
test('missing figures are explicitly unavailable and only male fatality cards are shown',()=>{
 assert.match(code,/Data unavailable/);
 assert.match(code,/Do not combine overlapping estimates/);
 assert.match(code,/root\.replaceChildren\(nav,hero,fatalityPanel\(\),content\)/);
 assert.doesNotMatch(code,/root\.insertBefore\(fatalityPanel\(\),theaters\)/);
});

test('fatality dashboard filters to men and omits both all-sex cards',()=>{
 assert.match(code,/r\.theater===selected\.id&&r\.sex==='men'/);
 assert.doesNotMatch(code,/Military fatalities · all sexes|Civilian fatalities · all sexes/);
});

test('Male Casualties appears in theater only and groups men by explicit country and role',()=>{
 assert.match(code,/el\('h2','Male Casualties'\)/);
 assert.match(code,/r\.countryCode===code&&r\.group===group/);
 assert.match(code,/Military men killed/);
 assert.match(code,/Adult civilian men killed/);
 assert.deepEqual(fatalityCountries('ukraine',seed.records),['UA','RU']);
 assert.deepEqual(fatalityCountries('haiti',[]),['HT']);
 assert.equal(seed.records[0].countryBasis,'location');
});
