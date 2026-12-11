// Extends app.json with build-time settings from the environment.
// EXPO_BASE_URL: path the web app is served from, e.g. "/SchildiApp" on GitHub Pages.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
