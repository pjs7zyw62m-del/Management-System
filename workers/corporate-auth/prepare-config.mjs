import { readFileSync, writeFileSync } from 'node:fs';
const id=(process.env.CORPORATE_D1_DATABASE_ID||'').trim();
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw new Error('Set CORPORATE_D1_DATABASE_ID to the existing blackcell-corporate-db UUID. No deployment performed.');
const cfg=JSON.parse(readFileSync(new URL('./wrangler.jsonc',import.meta.url),'utf8'));
if(cfg.name!=='blackcell-corporate-auth')throw new Error('Unexpected Worker target.');
cfg.d1_databases=[{binding:'CORPORATE_DB',database_name:'blackcell-corporate-db',database_id:id}];
cfg.keep_vars=true;
writeFileSync(new URL('./wrangler.jsonc',import.meta.url),JSON.stringify(cfg,null,2)+'\n');
console.log('Staging Worker configuration prepared. Existing runtime variables retained.');
