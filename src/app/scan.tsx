import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { USER_QR_PREFIX } from '@/backend/remote';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Ersti, Ticket } from '@/data/types';
import { formatEuro, useMeId, useOPhase } from '@/store/ophase-store';

/**
 * Tutors scan an Ersti's QR code for one ticket offer:
 * no ticket yet → sell one (paid in cash); existing ticket → mark paid or check in.
 */
export default function ScanScreen() {
  const { offerId } = useLocalSearchParams<{ offerId: string }>();
  const { state, dispatch } = useOPhase();
  const meId = useMeId();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState<{ ersti?: Ersti; userId: string }>();
  const [busy, setBusy] = useState(false);
  const lastScan = useRef('');

  const offer = state.ticketOffers.find((o) => o.id === offerId);
  if (!offer) {
    return (
      <Screen title="Scannen" inTabs={false}>
        <ThemedText>Ticket-Angebot nicht gefunden.</ThemedText>
      </Screen>
    );
  }

  const ticket: Ticket | undefined = scanned
    ? state.tickets.find((t) => t.offerId === offer.id && t.userId === scanned.userId)
    : undefined;

  const onScan = ({ data }: { data: string }) => {
    if (scanned || data === lastScan.current) return;
    lastScan.current = data;
    if (!data.startsWith(USER_QR_PREFIX)) return;
    const userId = data.slice(USER_QR_PREFIX.length);
    setScanned({ userId, ersti: state.erstis.find((e) => e.id === userId) });
  };

  const next = () => {
    setScanned(undefined);
    lastScan.current = '';
  };

  const run = async (action: Parameters<typeof dispatch>[0]) => {
    setBusy(true);
    await dispatch(action);
    setBusy(false);
  };

  return (
    <Screen title={`Scannen: ${offer.title}`} inTabs={false}>
      <ThemedText type="smallBold">
        {offer.title}
        {offer.priceCents ? ` · ${formatEuro(offer.priceCents)}` : ''}
      </ThemedText>

      {!permission ? null : !permission.granted ? (
        <Card>
          <ThemedText>Zum Scannen braucht die App Zugriff auf die Kamera.</ThemedText>
          <Row>
            <Button label="Kamera erlauben" onPress={requestPermission} />
          </Row>
        </Card>
      ) : !scanned ? (
        <View style={styles.cameraBox}>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={onScan}
          />
        </View>
      ) : (
        <Card>
          <ThemedText type="smallBold">{scanned.ersti?.name ?? 'Unbekanntes Konto'}</ThemedText>
          {!scanned.ersti ? (
            <ThemedText type="small">
              Dieses Konto ist nicht als Ersti bekannt. Lade die Seite neu oder trag die Person per Name ein.
            </ThemedText>
          ) : !ticket ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                Hat noch kein Ticket.
              </ThemedText>
              <Row>
                <Button
                  label={busy ? '…' : 'Bar bezahlt, Ticket ausstellen'}
                  disabled={busy}
                  onPress={() =>
                    run({
                      type: 'addTicket',
                      offerId: offer.id,
                      holderName: scanned.ersti!.name,
                      userId: scanned.userId,
                      paid: true,
                      collectedBy: meId,
                    })
                  }
                />
              </Row>
            </>
          ) : (
            <>
              <ThemedText>
                {ticket.paid ? '✓ Bezahlt' : '✗ Noch nicht bezahlt'}
                {ticket.checkedIn ? ' · schon eingelassen' : ''}
              </ThemedText>
              <Row>
                {!ticket.paid && (
                  <Button
                    label="Bar bezahlt"
                    disabled={busy}
                    onPress={() => run({ type: 'setTicketPaid', ticketId: ticket.id, paid: true, collectedBy: meId })}
                  />
                )}
                {!ticket.checkedIn && (
                  <Button
                    label="Einlassen"
                    variant="secondary"
                    disabled={busy}
                    onPress={() => run({ type: 'toggleCheckIn', ticketId: ticket.id })}
                  />
                )}
              </Row>
            </>
          )}
          <Row>
            <Button label="Nächste Person scannen" variant="secondary" onPress={next} />
          </Row>
        </Card>
      )}

      <Row>
        <Button label="Fertig" variant="secondary" onPress={() => router.back()} />
      </Row>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cameraBox: { borderRadius: Spacing.three, overflow: 'hidden', aspectRatio: 1, width: '100%', maxWidth: 480 },
  camera: { flex: 1 },
});
