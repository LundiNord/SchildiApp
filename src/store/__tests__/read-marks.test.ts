import AsyncStorage from '@react-native-async-storage/async-storage';

import { clearReadMarks, loadReadMarks, saveReadMarks } from '@/store/read-marks';

// Unread counts are kept per account on this device only (store/read-marks.ts)
describe('read marks on this device', () => {
  beforeEach(() => AsyncStorage.clear());

  it('are undefined until this account opened the chats here', async () => {
    await expect(loadReadMarks('u1')).resolves.toBeUndefined();
  });

  it('are saved per account and deleted on logout', async () => {
    await saveReadMarks('u1', { chatA: 100, chatB: 200 });
    await saveReadMarks('u2', { chatA: 5 });
    await expect(loadReadMarks('u1')).resolves.toEqual({ chatA: 100, chatB: 200 });
    await expect(loadReadMarks('u2')).resolves.toEqual({ chatA: 5 });
    await clearReadMarks('u1');
    await expect(loadReadMarks('u1')).resolves.toBeUndefined();
    await expect(loadReadMarks('u2')).resolves.toEqual({ chatA: 5 });
  });

  it('survive broken or odd storage contents', async () => {
    await AsyncStorage.setItem('schildi-app/chat-read/u1', '{not json');
    await expect(loadReadMarks('u1')).resolves.toBeUndefined();
    await AsyncStorage.setItem('schildi-app/chat-read/u1', '42');
    await expect(loadReadMarks('u1')).resolves.toBeUndefined();
  });

  it('never throw when the storage fails', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValueOnce(new Error('locked'));
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('locked'));
    await expect(saveReadMarks('u1', {})).resolves.toBeUndefined();
    await expect(clearReadMarks('u1')).resolves.toBeUndefined();
    await expect(loadReadMarks('u1')).resolves.toBeUndefined();
  });
});
