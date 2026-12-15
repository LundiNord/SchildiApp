import type { Ticket, TicketOffer } from '@/data/types';
import { checkTicket, eventTicketStatus, qrCodeMatches } from '@/store/ophase-store';

const offer = (id: string, eventId?: string): TicketOffer => ({ id, title: id, priceCents: 500, eventId, createdAt: 0 });
const ticket = (offerId: string, userId: string, paid: boolean): Ticket => ({
  id: `${offerId}-${userId}`,
  offerId,
  userId,
  holderName: userId,
  code: 'X',
  paid,
  checkedIn: false,
  createdAt: 0,
});

const offers = [offer('fee'), offer('pizza', 'e-pizza'), offer('with', 'e-cocktail'), offer('without', 'e-cocktail')];

describe('eventTicketStatus', () => {
  it('lists the offers linked to the event, without a ticket when none was bought', () => {
    const list = eventTicketStatus('e-cocktail', offers, [], 'u1');
    expect(list.map((x) => [x.offer.id, x.ticket])).toEqual([
      ['with', undefined],
      ['without', undefined],
    ]);
    expect(eventTicketStatus('e-none', offers, [], 'u1')).toEqual([]);
  });

  it('shows only the variant this person has a ticket for, paid or not', () => {
    const tickets = [ticket('without', 'u1', false), ticket('with', 'u2', true)];
    const list = eventTicketStatus('e-cocktail', offers, tickets, 'u1');
    expect(list).toHaveLength(1);
    expect(list[0].offer.id).toBe('without');
    expect(list[0].ticket?.paid).toBe(false);
  });

  it("ignores other people's tickets and works when logged out", () => {
    const tickets = [ticket('pizza', 'u2', true)];
    expect(eventTicketStatus('e-pizza', offers, tickets, 'u1')[0].ticket).toBeUndefined();
    expect(eventTicketStatus('e-pizza', offers, tickets, undefined)[0].ticket).toBeUndefined();
  });
});

describe('checkTicket', () => {
  const tickets: Ticket[] = [
    { ...ticket('pizza', 'u1', true), code: 'PAID123456' },
    { ...ticket('pizza', 'u2', true), code: 'INSIDE1234', checkedIn: true },
    { ...ticket('pizza', 'u3', false), code: 'OPEN123456' },
    { ...ticket('with', 'u4', true), code: 'OTHER12345' },
  ];

  it('by scanned account: valid, already in, unpaid or none', () => {
    expect(checkTicket('pizza', tickets, { userId: 'u1' })).toMatchObject({ kind: 'valid', ticket: { userId: 'u1' } });
    expect(checkTicket('pizza', tickets, { userId: 'u2' }).kind).toBe('alreadyIn');
    expect(checkTicket('pizza', tickets, { userId: 'u3' }).kind).toBe('unpaid');
    expect(checkTicket('pizza', tickets, { userId: 'u9' })).toEqual({ kind: 'none' });
  });

  it('finds the paid ticket of someone who also holds an unpaid one', () => {
    const twice: Ticket[] = [
      { ...ticket('pizza', 'u5', false), id: 'open' },
      { ...ticket('pizza', 'u5', true), id: 'paid' },
    ];
    expect(checkTicket('pizza', twice, { userId: 'u5' })).toMatchObject({ kind: 'valid', ticket: { id: 'paid' } });
  });

  it('only counts tickets for the checked offer', () => {
    expect(checkTicket('pizza', tickets, { userId: 'u4' })).toEqual({ kind: 'none' });
  });

  it('by typed ticket code, ignoring case and spaces', () => {
    expect(checkTicket('pizza', tickets, { code: ' paid123456 ' }).kind).toBe('valid');
    expect(checkTicket('pizza', tickets, { code: 'OTHER12345' })).toEqual({ kind: 'none' });
  });
});

describe('qrCodeMatches', () => {
  it("accepts only the person's real QR code", () => {
    const ersti = { id: 'e1', name: 'A', qrCode: 'secret' };
    expect(qrCodeMatches(ersti, 'secret')).toBe(true);
    expect(qrCodeMatches(ersti, 'guess')).toBe(false);
    // made from the account id alone
    expect(qrCodeMatches(ersti, undefined)).toBe(false);
  });

  it('falls back to the account id when the secret is not known', () => {
    expect(qrCodeMatches({ qrCode: undefined }, undefined)).toBe(true);
    expect(qrCodeMatches(undefined, 'x')).toBe(true);
  });
});
