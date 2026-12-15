import { describe, expect, it } from 'vitest';
import { createHash, createHmac } from 'node:crypto';
import { TencentSms, tc3Authorization } from '../../server/sms/tencent';

const CONFIG = { secretId: 'AKIDtest', secretKey: 'keytest', appId: '1400881003', signName: '北京星辰永伴科技有限公司', templateId: '2802922' };
const NOW = 1_800_000_000_000;

function fakeFetch(response: any, ok = true) {
  const calls: any[] = [];
  const fn = async (url: string, init: any) => { calls.push({ url, ...init }); return { ok, status: ok ? 200 : 500, json: async () => response }; };
  return { fn, calls };
}

describe('TencentSms', () => {
  it('sends the code with template 2802922, +86 number and TC3 headers', async () => {
    const { fn, calls } = fakeFetch({ Response: { SendStatusSet: [{ Code: 'Ok' }], RequestId: 'r1' } });
    await new TencentSms(CONFIG, fn, () => NOW).send('13800138000', '123456');
    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call.url).toBe('https://sms.tencentcloudapi.com');
    expect(JSON.parse(call.body)).toEqual({
      PhoneNumberSet: ['+8613800138000'], SmsSdkAppId: '1400881003', SignName: '北京星辰永伴科技有限公司',
      TemplateId: '2802922', TemplateParamSet: ['123456'],
    });
    expect(call.headers['X-TC-Action']).toBe('SendSms');
    expect(call.headers['X-TC-Version']).toBe('2021-01-11');
    expect(call.headers['X-TC-Region']).toBe('ap-guangzhou');
    expect(call.headers['X-TC-Timestamp']).toBe('1800000000');
    expect(call.headers.Authorization).toBe(tc3Authorization('AKIDtest', 'keytest', call.body, 1_800_000_000));
  });

  it('fills extra template parameters', async () => {
    const { fn, calls } = fakeFetch({ Response: { SendStatusSet: [{ Code: 'Ok' }] } });
    await new TencentSms({ ...CONFIG, params: ['{code}', '5'] }, fn, () => NOW).send('13800138000', '654321');
    expect(JSON.parse(calls[0].body).TemplateParamSet).toEqual(['654321', '5']);
  });

  it('throws 502 and logs a masked number when Tencent refuses', async () => {
    const logs: string[] = [];
    const { fn } = fakeFetch({ Response: { SendStatusSet: [{ Code: 'LimitExceeded.PhoneNumberDailyLimit', Message: 'limit' }], RequestId: 'r2' } });
    await expect(new TencentSms(CONFIG, fn, () => NOW, m => logs.push(m)).send('13800138000', '1')).rejects.toMatchObject({ status: 502 });
    expect(logs[0]).toContain('138****8000');
    expect(logs[0]).not.toContain('13800138000');
    const { fn: errFn } = fakeFetch({ Response: { Error: { Code: 'AuthFailure.SignatureFailure', Message: 'bad' } } });
    await expect(new TencentSms(CONFIG, errFn, () => NOW, () => {}).send('13800138000', '1')).rejects.toMatchObject({ status: 502 });
  });
});

describe('tc3Authorization', () => {
  it('follows the TC3-HMAC-SHA256 steps', () => {
    const payload = '{"a":1}', ts = 1_800_000_000, date = '2027-01-15';
    const sha = (s: string) => createHash('sha256').update(s).digest('hex');
    const canonical = `POST\n/\n\ncontent-type:application/json; charset=utf-8\nhost:sms.tencentcloudapi.com\n\ncontent-type;host\n${sha(payload)}`;
    const toSign = `TC3-HMAC-SHA256\n${ts}\n${date}/sms/tc3_request\n${sha(canonical)}`;
    const h = (k: any, s: string) => createHmac('sha256', k).update(s).digest();
    const sig = createHmac('sha256', h(h(h('TC3sk', date), 'sms'), 'tc3_request')).update(toSign).digest('hex');
    expect(tc3Authorization('sid', 'sk', payload, ts))
      .toBe(`TC3-HMAC-SHA256 Credential=sid/${date}/sms/tc3_request, SignedHeaders=content-type;host, Signature=${sig}`);
  });
});
