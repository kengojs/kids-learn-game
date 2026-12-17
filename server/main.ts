import { createServer } from 'node:http';
import { createApp } from './app';
import { SqliteStore } from './store/sqlite';
import { DevSms } from './sms/dev';
import { TencentSms } from './sms/tencent';
import { prepareServerRules } from './content';

/* Environment (online-server-spec §1.6 部署):
   PORT (8787), HOST (::1 = this machine only; '::' or 0.0.0.0 to listen on the network, normally behind a reverse proxy
   that adds HTTPS), SERVER_DB, CONTENT_DIR, CONTENT_MANIFEST, TRIAL_DAYS, MIN_CLIENT_VERSION,
   SMS_PROVIDER=dev (codes in the reply) | tencent (real SMS: TENCENT_SMS_SECRET_ID, TENCENT_SMS_SECRET_KEY, TENCENT_SMS_APP_ID,
   TENCENT_SMS_SIGN, TENCENT_SMS_TEMPLATE, optional TENCENT_SMS_PARAMS like "{code},5", TENCENT_SMS_REGION), DEV_CHEATS=1, CORS_ORIGINS (comma list of extra web origins),
   TRUST_PROXY=1 (behind one reverse proxy), MOCK_PURCHASE=1 (free VIP without payment; on with DEV_CHEATS),
   ALLOW_LEGACY_IMPORT=1 (an account's first save is taken whole; off unless set),
   ANALYTICS_RETENTION_DAYS (raw analytics rows kept, default 90; daily rollups are kept),
   ADMIN_ALLOW_NETS (comma CIDRs the admin API answers from; default this machine, private LANs, Tailscale 100.64.0.0/10),
   ADMIN_CORS_ORIGINS (comma web origins of the admin front end when served from another origin),
   TZ=Asia/Shanghai (days — daily upkeep and every analytics day — are the server's local days; deploy/yuling-server.service sets it). */
const env = process.env;
const port = Number(env.PORT ?? 8787), host = env.HOST ?? '::1';
const devCheats = env.DEV_CHEATS === '1';
const list = (s?: string) => (s ?? '').split(',').map(x => x.trim()).filter(Boolean);
function makeSms() {
  if (env.SMS_PROVIDER !== 'tencent') return new DevSms();
  const need = ['TENCENT_SMS_SECRET_ID', 'TENCENT_SMS_SECRET_KEY', 'TENCENT_SMS_APP_ID', 'TENCENT_SMS_SIGN', 'TENCENT_SMS_TEMPLATE'];
  const missing = need.filter(k => !env[k]);
  if (missing.length) { console.error(`[server] SMS_PROVIDER=tencent needs ${missing.join(', ')}`); process.exit(1); }
  return new TencentSms({
    secretId: env.TENCENT_SMS_SECRET_ID!, secretKey: env.TENCENT_SMS_SECRET_KEY!, appId: env.TENCENT_SMS_APP_ID!,
    signName: env.TENCENT_SMS_SIGN!, templateId: env.TENCENT_SMS_TEMPLATE!, region: env.TENCENT_SMS_REGION || undefined,
    params: env.TENCENT_SMS_PARAMS ? env.TENCENT_SMS_PARAMS.split(',').map(x => x.trim()) : undefined,
  });
}
const store = new SqliteStore(env.SERVER_DB ?? 'server/data/server.sqlite');
const app = createApp({
  store, sms: makeSms(),
  config: {
    devSmsCode: env.SMS_PROVIDER === 'dev', trialDays: Number(env.TRIAL_DAYS ?? 7), minClientVersion: Number(env.MIN_CLIENT_VERSION ?? 7),
    manifestPath: env.CONTENT_MANIFEST, devCheats,
    legacyImport: env.ALLOW_LEGACY_IMPORT === '1',
    mockPurchase: env.MOCK_PURCHASE === '1' || devCheats,
    trustProxy: env.TRUST_PROXY === '1',
    corsOrigins: (env.CORS_ORIGINS ?? '').split(',').map(x => x.trim()).filter(Boolean),
    admin: { allowNets: list(env.ADMIN_ALLOW_NETS), corsOrigins: list(env.ADMIN_CORS_ORIGINS) },
    analytics: { retentionDays: Number(env.ANALYTICS_RETENTION_DAYS ?? 90) || 90 },
  },
});
const server = createServer(app);
// the rules need the content and the review scheduler before the first request
void prepareServerRules(env.CONTENT_DIR ?? 'public/content').then(() => server.listen(port, host, () => {
  // the telemetry timers (online sample, counter flush, nightly rollup) need the content tables, so they start now
  app.telemetry.start();
  const shown = host.includes(':') ? `[${host}]` : host;
  console.log(`Server listening on http://${shown}:${port}`);
  if (!devCheats && env.SMS_PROVIDER === 'dev') console.warn('[server] SMS_PROVIDER=dev: login codes are sent back in the reply — testing only');
}));
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => server.close(() => { app.telemetry.stop(); store.close?.(); process.exit(0); }));
