import type { Reminder } from '@/domain/reminders';

const mockPhone = { allowed: true, planned: new Map<string, Date>() };
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 }, SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: () => undefined, setNotificationChannelAsync: async () => null, useLastNotificationResponse: () => null,
  getPermissionsAsync: async () => ({ granted: mockPhone.allowed }),
  requestPermissionsAsync: async () => ({ granted: mockPhone.allowed }),
  cancelAllScheduledNotificationsAsync: async () => { mockPhone.planned.clear(); },
  scheduleNotificationAsync: async (n: { identifier: string; trigger: { date: Date } }) => { await Promise.resolve(); mockPhone.planned.set(n.identifier, n.trigger.date); },
}));
jest.mock('expo-router', () => ({ router: {} }));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));

import { planOnPhone } from '@/lib/reminders';

const list = (...ids: string[]): Reminder[] => ids.map((id, i) => ({ id, kind: 'water', at: new Date(2026, 2, 2, 11 + i), title: 'Water break', body: '', url: '/' }));
beforeEach(() => { mockPhone.allowed = true; mockPhone.planned.clear(); });

describe('planning reminders on the phone', () => {
  it('replaces the old plan', async () => {
    expect(await planOnPhone(list('a', 'b'))).toBe(true);
    expect(await planOnPhone(list('b', 'c'))).toBe(true);
    expect([...mockPhone.planned.keys()]).toEqual(['b', 'c']);
    expect(await planOnPhone([])).toBe(true);
    expect(mockPhone.planned.size).toBe(0);
  });

  it('says when the phone doesn’t allow it, so it is tried again later', async () => {
    mockPhone.allowed = false;
    expect(await planOnPhone(list('a'))).toBe(false);
    expect(mockPhone.planned.size).toBe(0);
    mockPhone.allowed = true;
    expect(await planOnPhone(list('a'))).toBe(true);
    expect([...mockPhone.planned.keys()]).toEqual(['a']);
  });

  it('keeps only the newest plan when several come at once', async () => {
    await Promise.all([planOnPhone(list('a', 'b', 'c')), planOnPhone(list('d')), planOnPhone(list('e', 'f'))]);
    expect([...mockPhone.planned.keys()]).toEqual(['e', 'f']);
  });
});
