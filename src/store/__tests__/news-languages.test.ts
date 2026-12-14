import { toAnnouncement } from '@/backend/remote';
import { announcementText } from '@/store/ophase-store';

const rec = (fields: Record<string, unknown>) => ({ collectionId: 'c', collectionName: 'x', ...fields }) as never;

describe('news in two languages', () => {
  it('maps the English text, empty as missing', () => {
    expect(toAnnouncement(rec({ id: 'a', text: 'Hallo', textEn: 'Hello' })).textEn).toBe('Hello');
    expect(toAnnouncement(rec({ id: 'b', text: 'Hallo', textEn: '' })).textEn).toBeUndefined();
    expect(toAnnouncement(rec({ id: 'c', text: 'Hallo' })).textEn).toBeUndefined();
  });

  it('shows English in the English app when there is an English text', () => {
    expect(announcementText({ text: 'Hallo', textEn: 'Hello' }, 'en')).toBe('Hello');
  });

  it('falls back to German without an English text', () => {
    expect(announcementText({ text: 'Hallo' }, 'en')).toBe('Hallo');
    expect(announcementText({ text: 'Hallo', textEn: '   ' }, 'en')).toBe('Hallo');
  });

  it('always shows German in the German app', () => {
    expect(announcementText({ text: 'Hallo', textEn: 'Hello' }, 'de')).toBe('Hallo');
  });
});
