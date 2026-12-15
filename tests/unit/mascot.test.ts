import { it, expect } from 'vitest';
import { BuddySession, buddyDefaults, messageFor, type Cue } from '../../src/types/mascot';
import { createDefaultSettings } from '../../src/config/defaults';
import { DevBalanceSettingsSchema } from '../../src/validation/schemas';
it('consumes a reminder once across native and panel actions', () => {
  const session = new BuddySession();
  session.current = { id: 'current' } as Cue;
  expect(session.claim('old')).toBeUndefined();
  expect(session.claim('current')).toBeDefined();
  expect(session.claim('current')).toBeUndefined();
});
it('validates saved buddy preferences independently of water reminders', () => {
  const settings = createDefaultSettings();
  settings.buddy.enabled = false;
  settings.buddy.size = 142;
  settings.hydration.intervalMinutes = 37;
  expect(DevBalanceSettingsSchema.parse(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
  expect(settings.hydration.enabled).toBe(true);
  settings.buddy.size = 300;
  expect(DevBalanceSettingsSchema.safeParse(settings).success).toBe(false);
});
it('supports Tamil and literal custom text', () => {
  expect(messageFor(false, buddyDefaults, 30)).toBe('Drink a glass of water, then carry on.');
  expect(messageFor(true, buddyDefaults, 30)).toMatch(/[அ-ஹ]/);
  expect(messageFor(false, { ...buddyDefaults, message: ' My break ' }, 30)).toBe('My break');
});
