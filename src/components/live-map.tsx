import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Accent } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { center, fitZoom, type LatLng, MAX_ZOOM, MIN_ZOOM, tilesFor, toView } from '@/live/geo';

/**
 * OpenStreetMap's tile servers block requests with a generic User-Agent (Android's default
 * "okhttp/…"), see https://operations.osmfoundation.org/policies/tiles/. The app therefore names
 * itself. Browsers ignore this header and send their own User-Agent and Referer, which is fine.
 */
const TILE_HEADERS = {
  'User-Agent': `SchildiApp/${Constants.expoConfig?.version ?? '0'} (+https://github.com/LundiNord/SchildiApp)`,
};

export type MapPoint = LatLng & { id: string; title: string; kind: 'tutor' | 'me' };

const HEIGHT = 320;

/**
 * A small map from OpenStreetMap tiles, without a map SDK or API key. It shows all points (or
 * the selected one) and zooms with + and −; tapping a marker selects it.
 */
export function LiveMap({
  points,
  selectedId,
  onSelect,
}: {
  points: MapPoint[];
  selectedId?: string;
  onSelect?: (id: string | undefined) => void;
}) {
  const theme = useTheme();
  const t = useT();
  const [width, setWidth] = useState(0);
  const [zoomShift, setZoomShift] = useState(0);

  const selected = points.find((p) => p.id === selectedId);
  const focus = selected ? [selected] : points;
  const mid = center(focus);
  const baseZoom = selected ? 17 : fitZoom(focus, width, HEIGHT);
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, baseZoom + zoomShift));

  return (
    <View
      style={[styles.map, { backgroundColor: theme.backgroundElement }]}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      accessibilityLabel={t.live.mapLabel}>
      {mid && width > 0 && (
        <>
          {tilesFor(mid, zoom, width, HEIGHT).map((tile) => (
            <Image
              key={tile.key}
              source={{ uri: tile.url, headers: TILE_HEADERS }}
              style={[styles.tile, { left: tile.left, top: tile.top }]}
              cachePolicy="memory-disk"
              transition={100}
              accessible={false}
            />
          ))}
          {points.map((p) => {
            const pos = toView(p, mid, zoom, width, HEIGHT);
            if (pos.left < -20 || pos.top < -20 || pos.left > width + 20 || pos.top > HEIGHT + 20) return null;
            const isSelected = p.id === selectedId;
            return (
              <Pressable
                key={p.id}
                onPress={() => onSelect?.(isSelected ? undefined : p.id)}
                accessibilityRole="button"
                accessibilityLabel={p.title}
                hitSlop={8}
                style={[styles.marker, { left: pos.left - 70, top: pos.top - 9 }]}>
                <View
                  style={[
                    styles.dot,
                    p.kind === 'me' ? styles.me : styles.tutor,
                    isSelected && styles.dotSelected,
                  ]}
                />
                {p.kind === 'tutor' && (
                  <View style={styles.labelBox}>
                    <ThemedText type="small" style={styles.labelText} numberOfLines={1}>
                      {p.title}
                    </ThemedText>
                  </View>
                )}
              </Pressable>
            );
          })}
        </>
      )}
      {!mid && (
        <View style={styles.empty}>
          <ThemedText type="small" themeColor="textSecondary">
            {t.live.mapEmpty}
          </ThemedText>
        </View>
      )}
      {mid && (
        <View style={styles.zoom}>
          <ZoomButton label="+" onPress={() => setZoomShift((z) => Math.min(z + 1, MAX_ZOOM - baseZoom))} />
          <ZoomButton label="−" onPress={() => setZoomShift((z) => Math.max(z - 1, MIN_ZOOM - baseZoom))} />
          {(zoomShift !== 0 || selected) && (
            <ZoomButton
              label="⤢"
              accessibilityLabel={t.live.showAll}
              onPress={() => {
                setZoomShift(0);
                onSelect?.(undefined);
              }}
            />
          )}
        </View>
      )}
      {/* Required by the OpenStreetMap tile usage policy */}
      <Pressable
        style={styles.attribution}
        onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
        accessibilityRole="link">
        <ThemedText style={styles.attributionText}>© OpenStreetMap</ThemedText>
      </Pressable>
    </View>
  );
}

function ZoomButton({
  label,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [styles.zoomButton, pressed && { opacity: 0.6 }]}>
      <ThemedText type="smallBold" style={styles.zoomText}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  map: { height: HEIGHT, borderRadius: 12, overflow: 'hidden', position: 'relative' },
  tile: { position: 'absolute', width: 256, height: 256 },
  marker: { position: 'absolute', width: 140, alignItems: 'center' },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: '#ffffff' },
  tutor: { backgroundColor: Accent },
  me: { backgroundColor: '#2F6FED' },
  dotSelected: { transform: [{ scale: 1.3 }] },
  labelBox: {
    marginTop: 2,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.9)',
    maxWidth: 140,
  },
  labelText: { color: '#000000', fontSize: 12, lineHeight: 16 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  zoom: { position: 'absolute', right: 8, top: 8, gap: 6 },
  zoomButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomText: { color: '#000000', fontSize: 18 },
  attribution: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    paddingHorizontal: 4,
    backgroundColor: 'rgba(255,255,255,0.8)',
  },
  attributionText: { color: '#333333', fontSize: 10, lineHeight: 14 },
});
