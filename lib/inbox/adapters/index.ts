import type { ChannelType } from '../normalizer';

export type AdapterResult = { configured: boolean; accepted: boolean; detail: string };
export interface ChannelAdapter {
  channel: Extract<ChannelType, 'whatsapp' | 'social' | 'custom'>;
  send(input: { destination: string; body: string; threadId: string }): Promise<AdapterResult>;
}
function unavailable(channel: string): AdapterResult { return { configured: false, accepted: false, detail: `${channel} adapter is not configured. The outbound message was not sent.` }; }
export const whatsappAdapter: ChannelAdapter = { channel: 'whatsapp', async send() { return unavailable('WhatsApp Business Cloud'); } };
export const telegramAdapter: ChannelAdapter = { channel: 'custom', async send() { return unavailable('Telegram Bot API'); } };
export const metaAdapter: ChannelAdapter = { channel: 'social', async send() { return unavailable('Meta Graph'); } };
export function adapterFor(channel: string) { if (channel === 'whatsapp') return whatsappAdapter; if (channel === 'social') return metaAdapter; return telegramAdapter; }
