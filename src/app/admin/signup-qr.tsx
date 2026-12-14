import * as Linking from 'expo-linking';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type ViewInstance } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { getPb } from '@/backend/pb';
import { ThemedText } from '@/components/themed-text';
import { canSaveQrImage, saveQrImage } from '@/components/save-qr-image';
import { Button, Card, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { signupLink } from '@/data/signup-link';
import { useT } from '@/i18n';
import { describeError, useIsAdmin, useOPhase } from '@/store/ophase-store';

type SignupCodes = { ersti: string; tutor: string; webAppUrl: string };

/**
 * Admins only: QR codes that open "Neues Konto" with the Ersti or tutor activation code filled in.
 * The codes stay in server/.env; the server hands them only to admins
 * (GET /api/schildi/signup-codes in server/pb_hooks/signup_code.pb.js).
 */
export default function SignupQrScreen() {
  const { ready } = useOPhase();
  const isAdmin = useIsAdmin();
  const t = useT();
  const [codes, setCodes] = useState<SignupCodes>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    getPb()
      .send<SignupCodes>('/api/schildi/signup-codes', { method: 'GET' })
      .then((res) => active && setCodes(res))
      .catch((err) => active && setError(describeError(err)));
    return () => {
      active = false;
    };
  }, [isAdmin]);

  if (!ready) return null;
  if (!isAdmin) {
    return (
      <Screen title={t.screens.signupQr} inTabs={false}>
        <ThemedText>{t.admin.onlyAdmins}</ThemedText>
      </Screen>
    );
  }

  const base = codes?.webAppUrl || appLoginUrl();

  return (
    <Screen title={t.screens.signupQr} inTabs={false}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.signupQr.intro}
      </ThemedText>
      {error && <ThemedText type="small">{error}</ThemedText>}
      {!codes && !error && <ThemedText type="small">{t.signupQr.loading}</ThemedText>}
      {codes && (
        <>
          {!codes.webAppUrl && (
            <ThemedText type="small" themeColor="textSecondary">
              {t.signupQr.noWebApp}
            </ThemedText>
          )}
          <CodeCard title={t.signupQr.ersti} code={codes.ersti} base={base} fileName="schildi-qr-erstis.png" />
          <CodeCard title={t.signupQr.tutor} code={codes.tutor} base={base} fileName="schildi-qr-tutoren.png" />
        </>
      )}
    </Screen>
  );
}

/**
 * Without WEB_APP_URL: the login screen of the app showing this page. On the web that is this
 * site (keeping a base path like /SchildiApp), in the installed app schildi://login.
 */
function appLoginUrl() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return window.location.href.split(/[?#]/)[0].replace(/\/admin\/signup-qr\/?$/, '/login');
  }
  return Linking.createURL('/login');
}

function CodeCard({ title, code, base, fileName }: { title: string; code: string; base: string; fileName: string }) {
  const t = useT();
  const link = code ? signupLink(code, base) : '';
  // On the web this is the DOM element around the QR code's SVG
  const qrBox = useRef<ViewInstance>(null);
  return (
    <Card>
      <ThemedText type="smallBold">{title}</ThemedText>
      {!code ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t.signupQr.notSet}
        </ThemedText>
      ) : (
        <>
          <View style={styles.qr}>
            <View style={styles.qrBg} ref={qrBox}>
              <QRCode value={link} size={240} />
            </View>
          </View>
          {canSaveQrImage && (
            <Row>
              <Button
                label={t.signupQr.saveImage}
                variant="secondary"
                onPress={() => saveQrImage(qrBox.current, fileName, `SchildiApp · ${title}`)}
              />
            </Row>
          )}
          <ThemedText type="small" selectable>
            {t.signupQr.code(code)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" selectable>
            {link}
          </ThemedText>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  qr: { alignItems: 'center', paddingVertical: Spacing.two },
  qrBg: { backgroundColor: '#ffffff', padding: Spacing.three, borderRadius: Spacing.two },
});
