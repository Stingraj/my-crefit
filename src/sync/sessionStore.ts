import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Keeps the login in the phone's keychain. Entries there are limited in size and
 * a login is longer than that, so it is split into numbered parts.
 */
const PART = 1800;
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

const phone = {
  async getItem(name: string): Promise<string | null> {
    const key = safe(name);
    const count = Number(await SecureStore.getItemAsync(`${key}.count`));
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(name: string, value: string): Promise<void> {
    const key = safe(name);
    const before = Number(await SecureStore.getItemAsync(`${key}.count`)) || 0;
    const count = Math.ceil(value.length / PART);
    for (let i = 0; i < count; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * PART, (i + 1) * PART));
    await SecureStore.setItemAsync(`${key}.count`, String(count));
    for (let i = count; i < before; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
  async removeItem(name: string): Promise<void> {
    const key = safe(name);
    const count = Number(await SecureStore.getItemAsync(`${key}.count`)) || 0;
    await SecureStore.deleteItemAsync(`${key}.count`);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
};

const browser = {
  getItem: async (key: string) => globalThis.localStorage.getItem(key),
  setItem: async (key: string, value: string) => globalThis.localStorage.setItem(key, value),
  removeItem: async (key: string) => globalThis.localStorage.removeItem(key),
};

export const sessionStore = Platform.OS === 'web' ? browser : phone;
