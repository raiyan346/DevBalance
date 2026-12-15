export const buddyDefaults = {
  enabled: true,
  size: 116,
  speed: 1,
  direction: 'right' as 'left' | 'right',
  walkSeconds: 4,
  bubbleSeconds: 10,
  sound: false,
  autoReveal: false,
  reducedMotion: false,
  random: false,
  message: '',
  mode: 'desktop' as 'panel' | 'desktop',
  hideInactive: true
};
export type BuddySettings = typeof buddyDefaults;
export type BuddyAction = 'drink' | 'snooze' | 'dismiss';
export type DesktopBuddyStatus = 'unavailable' | 'disconnected' | 'connecting' | 'connected';
export type Cue = {
  id: string;
  preview: boolean;
  settings: BuddySettings;
  ta: boolean;
  message: string;
  snooze: number;
  amount: number;
};
export function messageFor(ta: boolean, settings: BuddySettings, minutes: number) {
  const messages = ta
    ? [
        'ஒரு குவளை தண்ணீர் குடித்துவிட்டு வேலையைத் தொடருங்கள்.',
        'சிறிது தண்ணீர் குடித்து புத்துணர்ச்சி பெறுங்கள்!',
        'தண்ணீர் குடித்து உற்சாகமாக இருங்கள்!'
      ]
    : [
        'Drink a glass of water, then carry on.',
        'Hydration break! Drink some water.',
        'Even great developers need water.',
        'Take a sip and keep coding!',
        'Stay hydrated. Stay focused.',
        'Your code can wait. Take a water break.',
        'Hydrate your body, not just your code.',
        minutes + ' minutes completed. Water break!'
      ];
  return (
    settings.message.trim() ||
    messages[settings.random ? Math.floor(Math.random() * messages.length) : 0]
  );
}
export class BuddySession {
  current?: Cue;
  claim(id: string) {
    const cue = this.current;
    if (!cue || cue.id !== id) return;
    this.current = undefined;
    return cue;
  }
}
