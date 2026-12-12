const fs = require('node:fs');
const path = require('node:path');

// Extends app.json with build-time settings from the environment.
// EXPO_BASE_URL: path the web app is served from, e.g. "/SchildiApp" on GitHub Pages.
// GOOGLE_SERVICES_JSON: path to the Firebase config of the Android app (for push notifications);
//   without it, ./google-services.json is used if it exists. Never committed (see .gitignore).
// LIVE_BACKGROUND=1: Android build that keeps sharing the live location with the screen off
//   (foreground service with a notification). Only for APKs handed out directly: Google Play
//   requires an extra declaration for this, so store builds leave it off.
const googleServices =
  process.env.GOOGLE_SERVICES_JSON ||
  (fs.existsSync(path.resolve('google-services.json')) ? './google-services.json' : undefined);
const liveBackground = process.env.LIVE_BACKGROUND === '1';

module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    ...(googleServices ? { googleServicesFile: googleServices } : {}),
  },
  plugins: config.plugins.map((plugin) =>
    Array.isArray(plugin) && plugin[0] === 'expo-location'
      ? [
          plugin[0],
          {
            ...plugin[1],
            isAndroidForegroundServiceEnabled: liveBackground,
            ...(liveBackground ? { androidForegroundServiceIcon: './assets/images/android-icon-monochrome.png' } : {}),
          },
        ]
      : plugin,
  ),
  extra: { ...config.extra, liveBackground },
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
