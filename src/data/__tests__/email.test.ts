import { OPHASE_EMAIL, PRIVACY_EMAIL, revealEmail, TUTORS_EMAIL } from '@/data/email';

/** The addresses are stored shifted by one character (data/email.ts) */
it('reveals the stored addresses', () => {
  expect(revealEmail('bAc/ef')).toBe('a@b.de');
  expect(PRIVACY_EMAIL).toBe(['contact', 'nyxnord.de'].join('@'));
  expect(TUTORS_EMAIL).toBe(['tutoren', 'studierlangsam.de'].join('@'));
  expect(OPHASE_EMAIL).toBe(['kontakt', 'o-phase.com'].join('@'));
});
