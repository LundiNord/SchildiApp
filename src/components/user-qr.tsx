import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { parseUserQr, userQrValue } from '@/backend/remote';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { AuthUser, Id } from '@/data/types';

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

/** Camera that reports the account (and its secret code) from a personal QR code; other codes are ignored. */
export function UserQrScanner({ onScan }: { onScan: (userId: Id, qrCode?: string) => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const lastScan = useRef('');

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <Card>
        <ThemedText>Zum Scannen braucht die App Zugriff auf die Kamera.</ThemedText>
        <Row>
          <Button label="Kamera erlauben" onPress={requestPermission} />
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
          // The camera reports the same code many times a second
          const scanned = data === lastScan.current ? undefined : parseUserQr(data);
          if (!scanned) return;
          lastScan.current = data;
          onScan(scanned.userId, scanned.qrCode);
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
