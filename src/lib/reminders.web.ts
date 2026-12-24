import type { Reminder } from '@/domain/reminders';

/** A browser can only remind while the page is open, so it doesn't offer reminders. */
export const canRemind = false;
export const mayRemind = async () => false;
export const askToRemind = async () => false;
export async function planOnPhone(_list: readonly Reminder[]) {}
export function useReminderTap(_ready: boolean) {}
