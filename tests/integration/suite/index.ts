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
  await buddy.respond(later.id, 'snooze');
  assert.equal(snapshot().todayHydration.totalMl, before);
  assert.ok(
    Math.abs(snapshot().nextHydrationAt - Date.now() - settings.hydration.snoozeMinutes * 60000) <
      5000
  );
  const reminder = buddy.start(settings);
  await Promise.all([buddy.respond(reminder.id, 'drink'), buddy.respond(reminder.id, 'drink')]);
  assert.equal(snapshot().todayHydration.totalMl, before + settings.hydration.defaultGlassMl);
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
}
