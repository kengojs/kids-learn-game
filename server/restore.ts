import { SqliteStore } from './store/sqlite';
import { restoreRevision } from './store/restore';

const [phone,revArg]=process.argv.slice(2),rev=Number(revArg);
if(!/^1[3-9]\d{9}$/.test(phone??'')||!Number.isInteger(rev)||rev<1){console.error('Usage: npm run server:restore -- <phone> <rev>');process.exit(2);}
const store=new SqliteStore(process.env.SERVER_DB??'server/data/server.sqlite');
try {
  const user=store.userByPhone(phone);if(!user)throw new Error('account not found');
  const next=restoreRevision(store,user.id,rev);
  console.log(`Restored ${phone} rev ${rev} as new rev ${next.rev}`);
}catch(e){console.error(e instanceof Error?e.message:e);process.exitCode=1;}finally{store.close?.();}
