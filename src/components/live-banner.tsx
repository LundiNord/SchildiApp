import { router } from 'expo-router';
import { useEffect } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { isStaff } from '@/data/types';
import { localeTag, useI18n } from '@/i18n';
import { sharedFromHere, stopSharing, useLiveLocations, useShareState } from '@/live/live';
import { useOPhase } from '@/store/ophase-store';

/**
 * On the plan: Erstis see it only while tutors share their location; tutors always, to start sharing.
 * Opens the live map.
 */
export function LiveBanner() {
  const { auth } = useOPhase();
  const { lang, t } = useI18n();
  const locations = useLiveLocations(!!auth);
  const share = useShareState();
  // A point of ours while this app isn't sharing is left over if this device started it (app
  // closed while sharing): remove it. A point shared from another device of ours stays.
  const ownPoint = share.status === 'off' && !!auth && locations.some((l) => l.userId === auth.id);
  const userId = auth?.id;
  useEffect(() => {
    if (!ownPoint || !userId) return;
    let cancelled = false;
    sharedFromHere(userId).then((here) => {
      if (here && !cancelled) void stopSharing({ force: true });
    });
    return () => {
      cancelled = true;
    };
  }, [ownPoint, userId]);
  if (!auth) return null;
  const staff = isStaff(auth.role);
  if (!staff && locations.length === 0) return null;
  const l = t.live;
  const open = () => router.push('/live');
  const until =
    share.status !== 'off'
      ? new Date(share.until).toLocaleTimeString(localeTag(lang), { hour: '2-digit', minute: '2-digit' })
      : undefined;
  return (
    <Card onPress={open}>
      <ThemedText type="smallBold">{staff && locations.length === 0 ? l.tutorCard : l.banner(locations.length)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {until ? l.sharingUntil(until) : staff ? l.tutorCardText : l.bannerOpen}
      </ThemedText>
    </Card>
  );
}
