import { paypalUrl } from '@/data/paypal';

describe('paypalUrl', () => {
  it('fills in the amount on PayPal.Me links', () => {
    expect(paypalUrl('https://paypal.me/schildi', 1250)).toBe('https://paypal.me/schildi/12.50EUR');
    expect(paypalUrl('https://www.paypal.me/schildi/', 800)).toBe('https://www.paypal.me/schildi/8.00EUR');
    expect(paypalUrl('https://www.paypal.com/paypalme/schildi', 500)).toBe(
      'https://www.paypal.com/paypalme/schildi/5.00EUR',
    );
  });

  it('keeps links that already have an amount, and other links', () => {
    expect(paypalUrl('https://paypal.me/schildi/10EUR', 1250)).toBe('https://paypal.me/schildi/10EUR');
    expect(paypalUrl('https://example.org/pay', 1250)).toBe('https://example.org/pay');
    expect(paypalUrl('https://paypal.me/schildi', 0)).toBe('https://paypal.me/schildi');
  });
});
