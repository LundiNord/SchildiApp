import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { parseUserQr, userQrValue } from '@/backend/remote';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { AuthUser, Id } from '@/data/types';
import { useT } from '@/i18n';

/** The account's personal QR code: tutors scan it for tickets, anyone scans it to add you to a group. */
export function UserQrCode({ user, size = 200 }: { user: AuthUser; size?: number }) {
  return (
    <View style={styles.qr}>
      <View style={styles.qrBg}>
        <QRCode value={userQrValue(user)} size={size} />
      </View>
      <ThemedText type="smallBold">{user.name}</ThemedText>
    </View>
  );
}

/** How long the same QR code is ignored after it was scanned */
const SCAN_REPEAT_MS = 3000;

/** Camera that reports the account (and its secret code) from a personal QR code; other codes are ignored. */
export function UserQrScanner({ onScan }: { onScan: (userId: Id, qrCode?: string) => void }) {
  return <QrScanner parse={parseUserQr} onScan={(scanned) => onScan(scanned.userId, scanned.qrCode)} />;
}

/** Camera for QR codes: parse picks the codes it understands (undefined = ignore), onScan gets them. */
export function QrScanner<T>({ parse, onScan }: { parse: (data: string) => T | undefined; onScan: (scanned: T) => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const lastScan = useRef({ data: '', at: 0 });
  const t = useT();

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <Card>
        <ThemedText>{t.scan.cameraNeeded}</ThemedText>
        <Row>
          <Button label={t.scan.allowCamera} onPress={requestPermission} />
        </Row>
      </Card>
    );
  }
  return (
    <View style={styles.cameraBox}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          // The camera reports the same code many times a second; the same code again counts after a pause
          const now = Date.now();
          const repeat = data === lastScan.current.data && now - lastScan.current.at < SCAN_REPEAT_MS;
          const scanned = repeat ? undefined : parse(data);
          if (scanned === undefined) return;
          lastScan.current = { data, at: now };
          onScan(scanned);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  qr: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  qrBg: { backgroundColor: '#ffffff', padding: Spacing.three, borderRadius: Spacing.two },
  cameraBox: { borderRadius: Spacing.three, overflow: 'hidden', aspectRatio: 1, width: '100%', maxWidth: 480 },
  camera: { flex: 1 },
});
