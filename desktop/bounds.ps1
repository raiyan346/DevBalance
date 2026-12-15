Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class BuddyBounds {
 [StructLayout(LayoutKind.Sequential)] public struct Rect { public int L,T,R,B; }
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h,out Rect r);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
 [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr mode);
}
'@
[void][BuddyBounds]::SetThreadDpiAwarenessContext([IntPtr](-4))
$target=[IntPtr]::Zero
[uint32]$overlayPid=0
[void][uint32]::TryParse($env:BUDDY_OVERLAY_PID,[ref]$overlayPid)
while ($true) {
 $handle=[BuddyBounds]::GetForegroundWindow()
 [uint32]$ownerId=0
 [void][BuddyBounds]::GetWindowThreadProcessId($handle,[ref]$ownerId)
 $owner=Get-Process -Id $ownerId -ErrorAction SilentlyContinue
 if ($owner.ProcessName -in @('Code','Code - Insiders')) { $target=$handle }
 $targetOrPromptIsActive=$target -eq $handle -or ($overlayPid -gt 0 -and $ownerId -eq $overlayPid)
 $rect=New-Object BuddyBounds+Rect
 if ($target -eq [IntPtr]::Zero -or [BuddyBounds]::IsIconic($target) -or ![BuddyBounds]::GetWindowRect($target,[ref]$rect)) { 'minimized' }
 else {
 if (!$targetOrPromptIsActive) { 'inactive' }
 if ($targetOrPromptIsActive -or $env:BUDDY_BACKGROUND -eq '1') { '{0},{1},{2},{3}' -f $rect.L,$rect.T,($rect.R-$rect.L),($rect.B-$rect.T) }
 }
 Start-Sleep -Milliseconds 250
}
