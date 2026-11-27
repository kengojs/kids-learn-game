import { createServer } from 'node:http';
import { createApp } from './app';
import { SqliteStore } from './store/sqlite';
import { DevSms } from './sms/dev';
import { prepareServerRules } from './content';

const port=Number(process.env.PORT??8787),host='::1';
const store=new SqliteStore(process.env.SERVER_DB??'server/data/server.sqlite');
const app=createApp({store,sms:new DevSms(),config:{devSmsCode:process.env.SMS_PROVIDER==='dev',trialDays:Number(process.env.TRIAL_DAYS??7),minClientVersion:Number(process.env.MIN_CLIENT_VERSION??7),manifestPath:process.env.CONTENT_MANIFEST,devCheats:process.env.DEV_CHEATS==='1',legacyImport:process.env.ALLOW_LEGACY_IMPORT!=='0'}});
const server=createServer(app);
// the rules need the content and the review scheduler before the first request
void prepareServerRules(process.env.CONTENT_DIR??'public/content').then(()=>server.listen(port,host,()=>console.log(`Server listening on http://[::1]:${port}`)));
for(const sig of ['SIGINT','SIGTERM'] as const)process.on(sig,()=>server.close(()=>{store.close?.();process.exit(0);}));
