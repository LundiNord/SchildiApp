import { useState } from 'react';

import { LinkText } from '@/components/links';
import { LiveMap, type MapPoint } from '@/components/live-map';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Field, Row, Screen } from '@/components/ui';
import { isStaff } from '@/data/types';
import { localeTag, useI18n } from '@/i18n';
import { distance, formatDistance, osmLink } from '@/live/geo';
import {
  backgroundSharing,
  SHARE_MINUTES,
  startSharing,
  stopSharing,
  useLiveLocations,
  useOwnPosition,
  useNow,
  useShareState,
} from '@/live/live';
import { useOPhase } from '@/store/ophase-store';

/** Where the tutors are who share their location; tutors start and stop sharing here too. */
export default function LiveScreen() {
  const { auth } = useOPhase();
  const { lang, t } = useI18n();
  const locations = useLiveLocations(!!auth);
  const [selectedId, setSelectedId] = useState<string>();
  const [showMe, setShowMe] = useState(false);
  const own = useOwnPosition(showMe);
  const now = useNow();
  const l = t.live;

  if (!auth) return null;

  const points: MapPoint[] = locations.map((loc) => ({
    id: loc.id,
    lat: loc.lat,
    lng: loc.lng,
    title: loc.label ? `${loc.name} · ${loc.label}` : loc.name,
    kind: 'tutor',
  }));
  if (own.position) points.push({ id: 'me', ...own.position, title: l.me, kind: 'me' });

  return (
    <Screen title={l.title} inTabs={false}>
      {isStaff(auth.role) && <ShareCard elsewhere={locations.some((loc) => loc.userId === auth.id)} />}
      <ThemedText type="small" themeColor="textSecondary">
        {l.intro}
      </ThemedText>
      <LiveMap points={points} selectedId={selectedId} onSelect={setSelectedId} />
      <Row>
        <Button
          label={showMe ? l.hideMe : l.showMe}
          variant="secondary"
          onPress={() => setShowMe((v) => !v)}
        />
      </Row>
      <ThemedText type="small" themeColor="textSecondary">
        {own.denied ? l.meDenied : l.meNote}
      </ThemedText>

      {locations.length === 0 && <ThemedText>{l.nobody}</ThemedText>}
      {locations.map((loc) => {
        const minutes = Math.floor((now - loc.updated) / 60000);
        const details = [
          l.ago(minutes),
          own.position ? l.away(formatDistance(distance(own.position, loc), localeTag(lang))) : undefined,
          loc.accuracy && loc.accuracy > 30 ? l.accuracy(Math.round(loc.accuracy)) : undefined,
        ].filter(Boolean);
        return (
          <Card key={loc.id} onPress={() => setSelectedId(loc.id === selectedId ? undefined : loc.id)}>
            <ThemedText type="smallBold">
              {loc.id === selectedId ? '● ' : ''}
              {loc.name}
            </ThemedText>
            {!!loc.label && <ThemedText type="small">{loc.label}</ThemedText>}
            <ThemedText type="small" themeColor="textSecondary">
              {details.join(' · ')}
            </ThemedText>
            <LinkText url={osmLink(loc)} label={l.openOsm} />
          </Card>
        );
      })}
    </Screen>
  );
}

/**
 * Tutors: share this phone's location for a while, or stop.
 * elsewhere: the account's location is on the map, shared by another of its devices.
 */
function ShareCard({ elsewhere }: { elsewhere: boolean }) {
  const share = useShareState();
  const { lang, t } = useI18n();
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const l = t.live;
  const time = (ms: number) => new Date(ms).toLocaleTimeString(localeTag(lang), { hour: '2-digit', minute: '2-digit' });

  if (share.status !== 'off') {
    return (
      <Card>
        <ThemedText type="smallBold">{l.shareTitle}</ThemedText>
        <ThemedText type="small">{l.sharingUntil(time(share.until))}</ThemedText>
        {!!share.label && <ThemedText type="small">{share.label}</ThemedText>}
        <ThemedText type="small" themeColor="textSecondary">
          {share.status === 'starting' || !share.lastSent ? l.starting : l.lastSent(time(share.lastSent))}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {backgroundSharing() ? l.backgroundNote : l.keepOpen}
        </ThemedText>
        <Row>
          <Button
            label={l.stop}
            variant="danger"
            disabled={busy}
            onPress={async () => {
              setBusy(true);
              await stopSharing();
              setBusy(false);
            }}
          />
        </Row>
      </Card>
    );
  }

  return (
    <Card>
      <ThemedText type="smallBold">{l.shareTitle}</ThemedText>
      {elsewhere && (
        <>
          <ThemedText type="small">{l.elsewhere}</ThemedText>
          <Row>
            <Button
              label={l.stop}
              variant="danger"
              disabled={busy}
              onPress={async () => {
                setBusy(true);
                await stopSharing({ force: true });
                setBusy(false);
              }}
            />
          </Row>
        </>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        {l.shareWhat}
      </ThemedText>
      <Row>
        <Field placeholder={l.labelField} value={label} onChangeText={setLabel} maxLength={60} />
      </Row>
      <ThemedText type="small">{l.shareFor}</ThemedText>
      <Row>
        {SHARE_MINUTES.map((m) => (
          <Chip
            key={m}
            label={l.minutes(m)}
            selected={false}
            onPress={async () => {
              if (busy) return;
              setBusy(true);
              await startSharing(m, label);
              setBusy(false);
            }}
          />
        ))}
      </Row>
      {share.error && <ThemedText type="small">{share.error === 'permission' ? l.permission : l.failed}</ThemedText>}
    </Card>
  );
}
