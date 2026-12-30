import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { edgeExecutable, launchCabinWindow } from './cabin-window.js';

export function fullscreenAvailable() {
  return !!edgeExecutable();
}

// Minimizing with the browser's window API requires leaving fullscreen first.
// Use the isolated app's own HWND instead. No key injection or topmost flags.
const controlWindow = String.raw`
$ErrorActionPreference = 'Stop'
try {
  $p = [Diagnostics.Process]::GetProcessById([int]$env:CABIN_WINDOW_PID)
  [void]$p.Handle
  $born = ([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds()
  if ($p.Path -ine $env:CABIN_WINDOW_EXE -or $born -lt [long]$env:CABIN_WINDOW_FROM -or
      $born -gt [long]$env:CABIN_WINDOW_TO) { exit 1 }
  Add-Type -Namespace Cabin -Name Window -MemberDefinition @'
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
[DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int mode);
[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
// The default main window can be an IME overlay in Edge.
delegate bool Visit(IntPtr w, IntPtr unused);
[DllImport("user32.dll")] static extern bool EnumThreadWindows(uint tid, Visit callback, IntPtr param);
[DllImport("user32.dll")] static extern int GetClassName(IntPtr w, System.Text.StringBuilder name, int length);
[DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
[DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr w, int cmd);
[DllImport("user32.dll")] static extern int GetWindowLong(IntPtr w, int index);
public static IntPtr FindApp(System.Diagnostics.Process process) {
  IntPtr match = IntPtr.Zero;
  int count = 0;
  foreach(System.Diagnostics.ProcessThread t in process.Threads) {
    EnumThreadWindows((uint)t.Id, delegate(IntPtr w, IntPtr unused) {
      int owner;
      GetWindowThreadProcessId(w, out owner);
      if (owner != process.Id || !IsWindowVisible(w) || GetWindow(w, 4) != IntPtr.Zero ||
          (GetWindowLong(w, -20) & 0x88) != 0) return true; // owned, topmost or tool window
      var name = new System.Text.StringBuilder(64);
      GetClassName(w, name, name.Capacity);
      if (name.ToString() == "Chrome_WidgetWin_1") { match = w; count++; }
      return true;
    }, IntPtr.Zero);
  }
  return count == 1 ? match : IntPtr.Zero;
}
'@
  $h = [Cabin.Window]::FindApp($p)
  if ($h -eq [IntPtr]::Zero) { exit 1 }
  [int]$owner = 0
  [void][Cabin.Window]::GetWindowThreadProcessId($h, [ref]$owner)
  if ($owner -ne $p.Id -or $p.HasExited) { exit 1 }
  $hide = $env:CABIN_WINDOW_ACTION -eq 'minimize'
  if ($hide -ne [Cabin.Window]::IsIconic($h)) {
    $mode = if ($hide) {6} else {9}
    [void][Cabin.Window]::ShowWindowAsync($h, $mode)
    for ($i=0; $i -lt 25 -and $hide -ne [Cabin.Window]::IsIconic($h); $i++) { Start-Sleep -Milliseconds 20 }
  }
  if ($p.HasExited -or $hide -ne [Cabin.Window]::IsIconic($h)) { exit 1 }
  if (!$hide) {
    [void][Cabin.Window]::GetWindowThreadProcessId($h, [ref]$owner)
    if ($owner -ne $p.Id) { exit 1 }
    [void][Cabin.Window]::SetForegroundWindow($h)
    if ([Cabin.Window]::GetForegroundWindow() -ne $h) { exit 1 }
  }
  exit 0
} catch { exit 1 }
`;

export async function launchFullscreenWindow(url, launch=spawn, run=execFile) {
  let identity;
  const child = await launchCabinWindow(url, (exe, args, options) => {
    const from = Date.now() - 100;
    const app = launch(exe, args, options);
    identity = { CABIN_WINDOW_EXE:exe, CABIN_WINDOW_PID:String(app.pid),
      CABIN_WINDOW_FROM:String(from), CABIN_WINDOW_TO:String(Date.now() + 100) };
    return app;
  }, true).catch(() => null);
  if (!child) return null;
  const pid = child.pid;
  if (child.born) {
    identity.CABIN_WINDOW_PID=String(pid);
    identity.CABIN_WINDOW_FROM=String(child.born);
    identity.CABIN_WINDOW_TO=String(child.born);
  }
  const live = () => Number.isSafeInteger(pid) && pid>0 && child.pid===pid &&
    child.exitCode==null && child.signalCode==null && !child.killed;
  if (!live()) return null;

  let operation;
  child.once('exit', () => operation?.abort());
  async function control(action) {
    if (!live() || !path.isAbsolute(process.env.SystemRoot || '')) return false;
    operation?.abort();
    const task = operation = new AbortController();
    try {
      const shell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      return await new Promise(resolve => {
        run(shell, ['-NoProfile','-NonInteractive','-Command',controlWindow], {
          shell:false, windowsHide:true, timeout:3500, signal:task.signal,
          env:{ ...process.env, ...identity, CABIN_WINDOW_ACTION:action },
        }, err => resolve(!err && !task.signal.aborted && live()));
      });
    } catch { return false; }
    finally { if (operation===task) operation = null; }
  }
  child.focusCabin = () => control('focus');
  child.minimizeCabin = () => control('minimize');
  return child;
}
