import type { ScheduledEvent } from '../types';

export class EventQueue {
  private events: ScheduledEvent[] = [];

  setEvents(nextEvents: ScheduledEvent[]): void {
    const deduped = new Map<string, ScheduledEvent>();
    for (const evt of nextEvents) {
      deduped.set(evt.id, evt);
    }
    this.events = Array.from(deduped.values()).sort((a, b) => {
      if (a.triggerAt !== b.triggerAt) {
        return a.triggerAt - b.triggerAt;
      }
      if (a.priority !== b.priority) {
        return b.priority - a.priority;
      }
      return a.id.localeCompare(b.id);
    });
  }

  peekNext(): ScheduledEvent | null {
    return this.events[0] ?? null;
  }

  listAll(): ScheduledEvent[] {
    return [...this.events];
  }

  listUpcoming(limit = 10): ScheduledEvent[] {
    return this.events.slice(0, limit);
  }

  drainDueEvents(nowMs: number): ScheduledEvent[] {
    const due: ScheduledEvent[] = [];
    while (this.events.length > 0 && this.events[0].triggerAt <= nowMs) {
      const item = this.events.shift();
      if (item) {
        due.push(item);
      }
    }
    return due;
  }

  clear(): void {
    this.events = [];
  }
}
