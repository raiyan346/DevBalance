import * as vscode from 'vscode';
import assert from 'node:assert/strict';
export async function run() {
  const extension = vscode.extensions.getExtension('devbalance.devbalance');
  assert.ok(extension);
  const runtime = await extension.activate();
  assert.ok(extension.isActive);
  const commands = await vscode.commands.getCommands();
  for (const item of extension.packageJSON.contributes.commands)
    assert.ok(commands.includes(item.command), item.command);
  await vscode.commands.executeCommand('devbalance.openDashboard');
  const snapshot = () => runtime.getSnapshot();
  assert.equal(snapshot().prayerSchedule.prayers.length, 5);
  const before = snapshot().todayHydration.totalMl;
  const settings = snapshot().settings;
  const buddy = runtime.buddy;
  const preview = buddy.start(settings, true);
  await buddy.respond(preview.id, 'drink');
  assert.equal(snapshot().todayHydration.totalMl, before);
  const hidden = buddy.start({ ...settings, buddy: { ...settings.buddy, enabled: false } });
  await buddy.respond(hidden.id, 'dismiss');
  assert.equal(snapshot().todayHydration.totalMl, before);
  const later = buddy.start(settings);
  const snoozeStartedAt = Date.now();
  await buddy.respond(later.id, 'snooze');
  assert.equal(snapshot().todayHydration.totalMl, before);
  const nextHydrationAt = snapshot().nextHydrationAt;
  const snoozeMs = settings.hydration.snoozeMinutes * 60_000;
  assert.ok(
    nextHydrationAt !== null &&
      nextHydrationAt >= snoozeStartedAt + snoozeMs &&
      nextHydrationAt <= Date.now() + snoozeMs,
    `Snooze scheduled ${nextHydrationAt} instead of starting a ${snoozeMs} ms delay at the action time`
  );
  const reminder = buddy.start(settings);
  const drankAt = Date.now();
  await Promise.all([buddy.respond(reminder.id, 'drink'), buddy.respond(reminder.id, 'drink')]);
  assert.equal(snapshot().todayHydration.totalMl, before + settings.hydration.defaultGlassMl);
  const fullInterval = settings.hydration.intervalMinutes * 60000;
  assert.equal(snapshot().hydrationSnoozed, false);
  assert.ok(
    snapshot().nextHydrationAt >= drankAt + fullInterval &&
      snapshot().nextHydrationAt <= Date.now() + fullInterval
  );
  await runtime.handleWebviewMessage({ type: 'undoLastWater' });
  assert.equal(snapshot().todayHydration.totalMl, before);
  await runtime.handleWebviewMessage({ type: 'logWater', amountMl: 250 });
  assert.equal(snapshot().todayHydration.totalMl, before + 250);
  await runtime.handleWebviewMessage({ type: 'undoLastWater' });
  assert.equal(snapshot().todayHydration.totalMl, before);
  await runtime.handleWebviewMessage({ type: 'pomodoroAction', action: 'start' });
  assert.equal(snapshot().pomodoro.isRunning, true);
  await runtime.handleWebviewMessage({ type: 'pomodoroAction', action: 'pause' });
  assert.equal(snapshot().pomodoro.isPaused, true);
  await runtime.handleWebviewMessage({ type: 'pomodoroAction', action: 'reset' });
  assert.equal(snapshot().pomodoro.isRunning, false);
  if (snapshot().desktopBuddyStatus !== 'unavailable') {
    await runtime.handleWebviewMessage({
      type: 'updateSettings',
      patch: { buddy: { mode: 'desktop', enabled: true } }
    });
    await runtime.handleWebviewMessage({ type: 'previewBuddy' });
    const deadline = Date.now() + 15_000;
    while (snapshot().desktopBuddyStatus === 'connecting' && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(snapshot().desktopBuddyStatus, 'connected');
    assert.equal(snapshot().todayHydration.totalMl, before);
  }
  if (process.env.DEVBALANCE_TEST_EXPIRY === '1') {
    await runtime.settingsManager.updateSettings({
      hydration: { enabled: true, intervalMinutes: 1, respectWorkingHours: false },
      notifications: { respectQuietHours: false },
      buddy: { enabled: true, mode: 'desktop', walkSeconds: 1 }
    });
    await runtime.hydrationService.snooze(1);
    await runtime.scheduler.reconcile();
    const due = snapshot().nextHydrationAt;
    assert.ok(due > Date.now() + 58000);
    const oldId = buddy.session.current?.id;
    while (
      Date.now() < due + 7000 &&
      (!buddy.session.current || buddy.session.current.id === oldId)
    )
      await new Promise((r) => setTimeout(r, 100));
    const cue = buddy.session.current;
    assert.ok(cue && cue.id !== oldId && !cue.preview, 'No scheduled Buddy after expiry');
    assert.ok(Date.now() >= due);
    console.log('Scheduled Buddy fired at expiry');
    await new Promise((r) => setTimeout(r, 8000));
    assert.ok(!buddy.desktopDelivery, 'Desktop did not acknowledge or fall back');
    console.log('Buddy delivery: ' + (buddy.visible ? 'panel' : 'desktop'));
    await buddy.respond(cue.id, 'dismiss');
    assert.equal(snapshot().todayHydration.totalMl, before);
  }
}
