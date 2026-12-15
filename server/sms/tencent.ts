import { createHash, createHmac } from 'node:crypto';
import type { SmsSender } from './types';

/** Settings for Tencent Cloud SMS (API 2021-01-11, the same account and signature as en-admin). */
export interface TencentSmsConfig {
  secretId: string;
  secretKey: string;
  /** SmsSdkAppId, e.g. 1400881003 */
  appId: string;
  /** the approved signature text, e.g. 北京星辰永伴科技有限公司 */
  signName: string;
  /** the approved template id for the login code, e.g. 2802922 */
  templateId: string;
  /** template parameters in order; `{code}` is replaced by the code. Default `['{code}']`. */
  params?: string[];
  region?: string;
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) =>
  Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

const HOST = 'sms.tencentcloudapi.com';
const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const hmac = (key: string | Buffer, s: string) => createHmac('sha256', key).update(s, 'utf8').digest();

/** The TC3-HMAC-SHA256 Authorization header for one JSON POST to the SMS endpoint. */
export function tc3Authorization(secretId: string, secretKey: string, payload: string, timestamp: number): string {
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const canonical = ['POST', '/', '', `content-type:application/json; charset=utf-8\nhost:${HOST}\n`, 'content-type;host', sha256(payload)].join('\n');
  const scope = `${date}/sms/tc3_request`;
  const toSign = ['TC3-HMAC-SHA256', String(timestamp), scope, sha256(canonical)].join('\n');
  const signing = hmac(hmac(hmac(`TC3${secretKey}`, date), 'sms'), 'tc3_request');
  const signature = createHmac('sha256', signing).update(toSign, 'utf8').digest('hex');
  return `TC3-HMAC-SHA256 Credential=${secretId}/${scope}, SignedHeaders=content-type;host, Signature=${signature}`;
}

/** Sends login codes through Tencent Cloud SMS; throws when Tencent refuses, so the code is not stored. */
export class TencentSms implements SmsSender {
  constructor(
    private config: TencentSmsConfig,
    private fetchFn: FetchLike = fetch as unknown as FetchLike,
    private now: () => number = Date.now,
    private log: (message: string) => void = console.error,
  ) {}

  async send(phone: string, code: string): Promise<void> {
    const c = this.config;
    const payload = JSON.stringify({
      PhoneNumberSet: [`+86${phone}`],
      SmsSdkAppId: c.appId,
      SignName: c.signName,
      TemplateId: c.templateId,
      TemplateParamSet: (c.params ?? ['{code}']).map(p => p.replaceAll('{code}', code)),
    });
    const timestamp = Math.floor(this.now() / 1000);
    const res = await this.fetchFn(`https://${HOST}`, {
      method: 'POST',
      headers: {
        Authorization: tc3Authorization(c.secretId, c.secretKey, payload, timestamp),
        'Content-Type': 'application/json; charset=utf-8',
        Host: HOST,
        'X-TC-Action': 'SendSms',
        'X-TC-Version': '2021-01-11',
        'X-TC-Timestamp': String(timestamp),
        'X-TC-Region': c.region ?? 'ap-guangzhou',
      },
      body: payload,
      signal: AbortSignal.timeout(10_000),
    });
    const data = await res.json().catch(() => ({}));
    const r = data?.Response ?? {};
    const status = r.SendStatusSet?.[0];
    const masked = `${phone.slice(0, 3)}****${phone.slice(-4)}`;
    if (!res.ok || r.Error || status?.Code !== 'Ok') {
      const why = r.Error ? `${r.Error.Code}: ${r.Error.Message}` : status ? `${status.Code}: ${status.Message}` : `HTTP ${res.status}`;
      this.log(`[TencentSms] ${masked} failed (${why}) request ${r.RequestId ?? '-'}`);
      throw Object.assign(new Error('sms send failed'), { status: 502 });
    }
  }
}
