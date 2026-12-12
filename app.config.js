const fs = require('node:fs');
const path = require('node:path');

// Extends app.json with build-time settings from the environment.
// EXPO_BASE_URL: path the web app is served from, e.g. "/SchildiApp" on GitHub Pages.
// GOOGLE_SERVICES_JSON: path to the Firebase config of the Android app (for push notifications);
//   without it, ./google-services.json is used if it exists. Never committed (see .gitignore).
const googleServices =
  process.env.GOOGLE_SERVICES_JSON ||
  (fs.existsSync(path.resolve('google-services.json')) ? './google-services.json' : undefined);

module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    ...(googleServices ? { googleServicesFile: googleServices } : {}),
  },
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
