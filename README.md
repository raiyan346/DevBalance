![DevBalance](assets/icon.png)
# DevBalance
**Code. Hydrate. Pray. Repeat.**

A desktop VS Code extension for water intake, offline Salah schedules, movement breaks, Pomodoro sessions and personal reminders. Open **DevBalance: Open Dashboard** from the Command Palette. Use the sidebar icons to explore each feature and Analytics to open a wider history view.

## Install and configure
1. In Extensions, choose **… → Install from VSIX…**, select devbalance-1.0.0.vsix and reload if prompted.
2. In Salah, verify your coordinates, time zone, method and madhab. Chennai is the initial location, not an automatic location estimate. Check times against your mosque. Friday uses the configured congregation time in place of Dhuhr; without it Dhuhr remains. Saturday returns to the normal schedule.
3. Azan is off by default. Preview the bundled recording or select a local MP3/WAV, adjust volume, timing and individual prayers, then enable automatic playback if desired. Check quiet hours and focus preferences. Windows uses a local audio adapter; macOS uses afplay and Linux needs a supported player such as mpv or ffplay. Visual reminders do not require a player.
4. Set the glass size, daily goal and intervals in Hydration. Log a glass to update the animated water level. Use Focus for sessions and wellness breaks, and Reminders for custom schedules. Settings includes English/Tamil, hours, status bar, motion and JSON backup controls.

## Hydration Buddy
Open **DevBalance → Hydration → Hydration Buddy** and turn on **Enable animated buddy**. With **Enter from → Left**, the armored guardian walks to the center, shows “Time to hydrate,” then walks back to the left edge. Edit its entry side, height, speed, walk time, message duration, chime, motion and message from the same section. Select **Preview animation** to try the sequence without changing your water log.

Keep the panel open, opt into auto-reveal, or select **Show Buddy** on a native reminder. Drank Water records one configured glass; Snooze postpones the alert; Dismiss and timeout record nothing. Native and panel actions share a single-use reminder ID. The chime depends on webview audio permissions. Turning off the character keeps native reminders active.

### Optional Windows desktop mode
1. Install the [desktop companion](desktop/) with `npm ci --prefix desktop` from the source folder.
2. In **Hydration → Hydration Buddy**, set **Display** to **VS Code window (Windows)** and select **Connect Desktop Buddy**. If prompted, select the source project's `desktop` folder and approve the launch.
3. Once connected, select **Preview animation** with VS Code in the foreground. Keep hydration reminders enabled to see the same walk at your scheduled interval.

Reconnect after restarting VS Code. The companion positions the buddy using the VS Code window bounds. It hides on minimize and respects the inactive preference. If the overlay cannot display a scheduled prompt, DevBalance shows a native reminder with a **Show Buddy** action for the bottom panel.

The transparent SVG rig is based on the supplied character for local use. Do not publicly redistribute the artwork or derived bundle without appropriate rights. The original WebP is excluded from packaging.

## Architecture and privacy
    VS Code commands / React sidebar / analytics editor
                  ↓ validated messages (Zod)
    TypeScript runtime → settings and local history → Recharts
                  ↓
    event queue → scheduler → native notifications / audio adapters
                  ↑
    Adhan + Luxon, hydration, wellness, custom and focus services

Scheduling belongs to the extension host, not the visible dashboard. VS Code must remain running; sleep and OS notification settings may delay or silence alerts. Settings and activity records use VS Code storage. No account or telemetry is required. Optional online city lookup sends the search to Nominatim. Treat exported files as sensitive: they can contain location, prayer history or personal routines. Review VS Code Settings Sync separately.

## Development and contribution
Use Node 22 and npm ci. Press F5 to build and launch a development host. npm run dev watches sources. Run npm run typecheck, npm run lint, npm test and npm run test:integration. The Electron test downloads VS Code unless DEVBALANCE_CODE points to an installed executable. npm run package builds a local VSIX. Source layout: src/core for orchestration, src/services for domain logic, src/audio for players, src/storage for persistence, src/providers for native views, webview/src for React, tests for Vitest and Electron. Vite, Tailwind, Lucide and Framer Motion support the UI; esbuild bundles the host.

Contributions should include regression tests and translations for user-facing changes. For a release, verify light/dark and narrow layouts, record a short log-water/undo GIF and capture the dashboard and analytics with private data removed. Verify audio redistribution rights, publisher identity and repository URLs before signing in with npx vsce login and running npx vsce publish --packagePath devbalance-1.0.0.vsix. No automatic publishing is configured.

**Portfolio:** DevBalance separates a persistent event scheduler from disposable React views, combining timezone-aware prayer calculation and Friday overrides with local activity tracking, platform-specific audio and validated webview messages.

Roadmap: broader device playback tests, complete localization audit and accessible chart tables. MIT applies to code; third-party assets retain their respective rights.

