import { parseSignupLink, signupLink } from '@/data/signup-link';

describe('sign-up links', () => {
  it('points to the login screen of the web app', () => {
    expect(signupLink('ersti-code', 'https://schildi.example.de')).toBe('https://schildi.example.de/login?code=ersti-code');
    expect(signupLink('a b&c', 'https://example.de/SchildiApp/')).toBe('https://example.de/SchildiApp/login?code=a%20b%26c');
  });

  it('works with the app link too', () => {
    expect(signupLink('x', 'schildi://login')).toBe('schildi://login?code=x');
    expect(signupLink('x', 'exp://192.168.0.2:8081/--/login')).toBe('exp://192.168.0.2:8081/--/login?code=x');
  });

  it('reads the code back from a scanned link', () => {
    for (const base of ['https://schildi.example.de', 'https://example.de/SchildiApp', 'schildi://login']) {
      expect(parseSignupLink(signupLink('Schildi 2026!&', base))).toBe('Schildi 2026!&');
    }
    expect(parseSignupLink('https://example.de/login?lang=de&code=abc#top')).toBe('abc');
  });

  it('ignores other QR codes', () => {
    expect(parseSignupLink('schildi-user:abc:def')).toBeUndefined();
    expect(parseSignupLink('https://example.de/reset-password?token=abc')).toBeUndefined();
    expect(parseSignupLink('https://example.de/login?code=')).toBeUndefined();
    expect(parseSignupLink('https://example.de/login?code=%E0%A4%A')).toBeUndefined();
  });
});
