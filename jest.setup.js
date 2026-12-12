jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Tests see the German texts unless they switch the language themselves
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'de', languageTag: 'de-DE' }]),
}));
