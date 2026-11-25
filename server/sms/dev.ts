import type { SmsSender } from './types';
export class DevSms implements SmsSender {
  constructor(private log: (message: string) => void = console.log) {}
  async send(phone: string, code: string) { this.log(`[DevSms] ${phone}: ${code}`); }
}
