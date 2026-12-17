/* Admin accounts on the server machine (there is no sign-up over the API; design §5.1):
     npm run server:admin -- create <name> [admin|viewer]   (password from ADMIN_PASSWORD, or typed)
     npm run server:admin -- passwd <name> | disable <name> | enable <name> | role <name> <admin|viewer> | list
   Uses SERVER_DB like the server. Ending sessions: disable, or passwd (all sessions of that admin end). */
import { createInterface } from 'node:readline/promises';
import { SqliteStore } from './store/sqlite';
import { createAdminAccount, adminPasswordProblem, ADMIN_AUTH } from './admin/auth';
import { hashPassword } from './routes/auth';
import type { AdminRole } from './admin/db';

const [cmd, name, arg] = process.argv.slice(2);
const store = new SqliteStore(process.env.SERVER_DB ?? 'server/data/server.sqlite');
const adm = store.admin();
async function password(): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const pw = await rl.question(`password (at least ${ADMIN_AUTH.minPassword} characters): `);
  rl.close();
  return pw;
}
const role = (r: string | undefined): AdminRole => { if (r === undefined || r === 'admin') return 'admin'; if (r === 'viewer') return 'viewer'; throw new Error('role: admin or viewer'); };
const need = () => { const a = name ? adm.adminByName(name) : undefined; if (!a) throw new Error('no such admin'); return a; };
try {
  if (cmd === 'create') {
    if (!name) throw new Error('create <name> [admin|viewer]');
    const a = await createAdminAccount(store, name, await password(), role(arg), Date.now());
    console.log(`created ${a.username} (${a.role})`);
  } else if (cmd === 'passwd') {
    const a = need(), pw = await password(), p = adminPasswordProblem(pw);
    if (p) throw new Error(p);
    adm.setAdminPassword(a.id, await hashPassword(pw)); adm.deleteSessionsOf(a.id);
    adm.audit({ adminId: a.id, action: 'password.reset.cli', at: Date.now() });
    console.log(`password changed for ${a.username}; its sessions ended`);
  } else if (cmd === 'disable' || cmd === 'enable') {
    const a = need(); adm.setAdminDisabled(a.id, cmd === 'disable'); if (cmd === 'disable') adm.deleteSessionsOf(a.id);
    adm.audit({ adminId: a.id, action: `admin.${cmd}.cli`, at: Date.now() });
    console.log(`${a.username} ${cmd}d`);
  } else if (cmd === 'role') {
    const a = need(); adm.setAdminRole(a.id, role(arg)); adm.audit({ adminId: a.id, action: 'admin.role.cli', summary: { role: arg }, at: Date.now() });
    console.log(`${a.username} is now ${arg}`);
  } else if (cmd === 'list') {
    for (const a of adm.listAdmins()) console.log(`${a.username}\t${a.role}\t${a.disabled ? 'disabled' : 'active'}\tlast login ${a.lastLoginAt ? new Date(a.lastLoginAt).toISOString() : '-'}`);
  } else {
    console.error('usage: create <name> [admin|viewer] | passwd <name> | disable <name> | enable <name> | role <name> <admin|viewer> | list');
    process.exitCode = 2;
  }
} catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; } finally { store.close(); }
