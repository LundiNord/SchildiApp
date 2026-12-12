import { pushStatus } from '@/push/push';
import { keyBytes } from '@/push/push.web';

describe('web push helpers', () => {
  it('turns the URL-safe base64 server key into bytes', () => {
    // "hello?" in standard base64 is "aGVsbG8/", URL-safe "aGVsbG8_"
    expect([...keyBytes('aGVsbG8_')]).toEqual([...Buffer.from('hello?')]);
    // Missing padding is fine: VAPID keys come without it
    expect([...keyBytes('AQID')]).toEqual([1, 2, 3]);
    expect([...keyBytes('AQ')]).toEqual([1]);
  });

  it('decodes a real 65-byte VAPID public key', () => {
    const key = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
    const bytes = keyBytes(key);
    expect(bytes).toHaveLength(65);
    expect(bytes[0]).toBe(4); // uncompressed P-256 point
  });
});

describe('native builds', () => {
  it('report push as unsupported', async () => {
    await expect(pushStatus({} as never)).resolves.toEqual({ state: 'unsupported', alle: false, events: false, news: false, live: false });
  });
});
