import { center, distance, fitZoom, formatDistance, osmLink, project, tilesFor, toView } from '@/live/geo';
import { active, applyEvent, backgroundSharing, fromRecord, sendPoint } from '@/live/live';

jest.mock('expo-location', () => ({}));
jest.mock('expo-keep-awake', () => ({}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));

// KIT Informatik (building 50.34) and the Schloss Karlsruhe, about 650 m apart
const KIT = { lat: 49.01395, lng: 8.41966 };
const SCHLOSS = { lat: 49.01405, lng: 8.40445 };

describe('map maths', () => {
  it('projects like the OpenStreetMap tile scheme', () => {
    // Tile 8575/5625 at zoom 14 contains the KIT campus (same as the reference formula with asinh)
    const p = project(KIT, 14);
    expect(Math.floor(p.x / 256)).toBe(8575);
    expect(Math.floor(p.y / 256)).toBe(5625);
    expect(project({ lat: 0, lng: 0 }, 0)).toEqual({ x: 128, y: 128 });
  });

  it('zooms so that all points fit, and close in on one point', () => {
    const z = fitZoom([KIT, SCHLOSS], 360, 320);
    expect(z).toBeGreaterThanOrEqual(14);
    expect(z).toBeLessThanOrEqual(16);
    const mid = center([KIT, SCHLOSS])!;
    for (const point of [KIT, SCHLOSS]) {
      const pos = toView(point, mid, z, 360, 320);
      expect(pos.left).toBeGreaterThanOrEqual(40);
      expect(pos.left).toBeLessThanOrEqual(320);
    }
    expect(fitZoom([KIT], 360, 320)).toBe(17);
    expect(fitZoom([], 360, 320)).toBe(15);
  });

  it('covers the whole view with tiles', () => {
    const tiles = tilesFor(KIT, 16, 360, 320);
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    expect(tiles.every((t) => t.url.startsWith('https://tile.openstreetmap.org/16/'))).toBe(true);
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.left + 256))).toBeGreaterThanOrEqual(360);
    expect(Math.max(...tiles.map((t) => t.top + 256))).toBeGreaterThanOrEqual(320);
  });

  it('measures and formats distances', () => {
    const d = distance(KIT, SCHLOSS);
    expect(d).toBeGreaterThan(1050);
    expect(d).toBeLessThan(1150);
    expect(formatDistance(d, 'de-DE')).toBe('1,1 km');
    expect(formatDistance(84, 'de-DE')).toBe('80 m');
    expect(formatDistance(3, 'en-GB')).toBe('10 m');
    expect(osmLink(KIT)).toBe('https://www.openstreetmap.org/?mlat=49.01395&mlon=8.41966#map=18/49.01395/8.41966');
  });
});

describe('live locations', () => {
  const record = (id: string, until: string, updated = '2026-12-12 10:00:00.000Z') =>
    fromRecord({ id, user: id, name: 'Tutor ' + id, label: '', lat: 49, lng: 8.4, accuracy: 12, until, updated });

  it('shares in the background only in builds made for it', () => {
    expect(backgroundSharing()).toBe(false);
  });

  it('reads PocketBase records', () => {
    const loc = record('a', '2026-12-12 11:00:00.000Z');
    expect(loc).toMatchObject({ id: 'a', userId: 'a', name: 'Tutor a', lat: 49, lng: 8.4, accuracy: 12 });
    expect(loc.until).toBe(Date.parse('2026-12-12T11:00:00.000Z'));
  });

  it('follows realtime events and hides expired ones', () => {
    let list = applyEvent([], 'create', record('a', '2026-12-12 11:00:00.000Z'));
    list = applyEvent(list, 'create', record('b', '2026-12-12 10:30:00.000Z', '2026-12-12 10:05:00.000Z'));
    list = applyEvent(list, 'update', record('a', '2026-12-12 11:00:00.000Z', '2026-12-12 10:01:00.000Z'));
    expect(list).toHaveLength(2);
    const now = Date.parse('2026-12-12T10:10:00Z');
    expect(active(list, now).map((l) => l.id)).toEqual(['b', 'a']);
    expect(active(list, Date.parse('2026-12-12T10:45:00Z')).map((l) => l.id)).toEqual(['a']);
    expect(applyEvent(list, 'delete', record('a', ''))).toHaveLength(1);
  });

  it('updates the own record by the account id, and creates it the first time', async () => {
    const calls: [string, unknown][] = [];
    let exists = false;
    const pb = {
      collection: () => ({
        update: async (id: string, body: unknown) => {
          calls.push(['update', { id, body }]);
          if (!exists) throw Object.assign(new Error('missing'), { status: 404 });
        },
        create: async (body: unknown) => {
          calls.push(['create', body]);
          exists = true;
        },
      }),
    } as never;
    const until = Date.parse('2026-12-12T11:00:00Z');
    await sendPoint(pb, 'u1', { lat: 49, lng: 8.4, accuracy: 7 }, until, 'Campus-Tour');
    await sendPoint(pb, 'u1', { lat: 49.1, lng: 8.4, accuracy: null }, until, 'Campus-Tour');
    expect(calls.map((c) => c[0])).toEqual(['update', 'create', 'update']);
    expect(calls[1][1]).toEqual({
      id: 'u1',
      user: 'u1',
      lat: 49,
      lng: 8.4,
      accuracy: 7,
      until: '2026-12-12T11:00:00.000Z',
      label: 'Campus-Tour',
    });
  });

  it("doesn't bring back a location that was stopped on another device", async () => {
    const calls: string[] = [];
    const pb = {
      collection: () => ({
        update: async () => {
          calls.push('update');
          throw Object.assign(new Error('missing'), { status: 404 });
        },
        create: async () => {
          calls.push('create');
        },
      }),
    } as never;
    const until = Date.parse('2026-12-12T11:00:00Z');
    expect(await sendPoint(pb, 'u1', { lat: 49, lng: 8.4 }, until, '', false)).toBe(false);
    expect(calls).toEqual(['update']);
  });
});
