import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { loopbackHttp } from './loopback-url.js';

export function edgeExecutable() {
  if (process.platform!=='win32') return null;
  const folders = [process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA];
  return folders.filter(dir => dir && path.isAbsolute(dir))
    .map(dir => path.join(dir,'Microsoft','Edge','Application','msedge.exe')).find(file => fs.existsSync(file)) || null;
}

// Only the app's own landing pages. No caller-supplied switches or executable.
export function windowPlan(value, fullscreen=false) {
  const url = loopbackHttp(value);
  if (!url?.port || url.origin+url.pathname!==value || url.hostname!=='127.0.0.1' ||
      !(fullscreen ? url.pathname==='/cabin-fullscreen' : ['/cabin','/desktop'].includes(url.pathname))) return null;
  const edge = edgeExecutable();
  if (!edge) return null;
  return {edge, args:[
    '--app='+url.href, ...(fullscreen ? [
      '--start-fullscreen', '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    ] : ['--window-size=1280,800']), '--no-first-run', '--no-default-browser-check',
    '--disable-sync', '--disable-background-mode', '--disable-background-networking',
    '--disable-features=msEdgeFirstRunExperience,msEdgeSigninOnRamp',
  ]};
}

// Some Windows compatibility configurations cause Edge to hand the app off
// to a second browser process. Hold that process handle, never a guessed PID.
// The browser command line stays in this local check and is never logged.
const watchSuccessor = String.raw`
$ErrorActionPreference = 'Stop'
try {
  $parent = [int]$env:CABIN_PARENT
  $filter = "Name='msedge.exe' AND ParentProcessId=$parent"
  $apps = @(Get-CimInstance -ClassName Win32_Process -Filter $filter | Where-Object {
    $cmd = $_.CommandLine
    $_.ExecutablePath -ieq $env:CABIN_APP_EXE -and $cmd -notmatch '(?:^|\s)--type=' -and
    $cmd -match '(?:^|\s)--edge-skip-compat-layer-relaunch(?:\s|$)' -and
    $cmd -match ('(?:^|\s)"?--app="?' + [regex]::Escape($env:CABIN_APP_URL) + '"?(?:\s|$)') -and
    $cmd -match ('(?:^|\s)"?--user-data-dir="?' + [regex]::Escape($env:CABIN_APP_DIR) + '"?(?:\s|$)')
  })
  if ($apps.Count -ne 1) { exit 1 }
  $p = [Diagnostics.Process]::GetProcessById([int]$apps[0].ProcessId)
  [void]$p.Handle
  $born = ([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds()
  if ($p.HasExited -or $p.Path -ine $env:CABIN_APP_EXE -or
      $born -lt [long]$env:CABIN_APP_FROM -or $born -gt [long]$env:CABIN_APP_TO -or
      [Math]::Abs($born - ([DateTimeOffset]$apps[0].CreationDate).ToUnixTimeMilliseconds()) -gt 2) { exit 1 }
  [Console]::WriteLine("$($p.Id) $born")
  $inputStream = [Console]::OpenStandardInput()
  $one = New-Object byte[] 1
  $read = $inputStream.ReadAsync($one,0,1)
  while (!$p.WaitForExit(200)) {
    if ($read.IsCompleted) {
      if ($read.Result -eq 1 -and $one[0] -eq 1 -and !$p.HasExited) { $p.Kill(); $p.WaitForExit() }
      break
    }
  }
} catch { exit 1 }
`;

export function followEdge({pid,exe,url,profile,from,to}, launch=spawn) {
  if (!Number.isSafeInteger(pid) || pid<=0 || !path.isAbsolute(process.env.SystemRoot || '')) return null;
  const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const watch=launch(shell,['-NoProfile','-NonInteractive','-Command',watchSuccessor],{
    shell:false,windowsHide:true,stdio:['pipe','pipe','ignore'],
    env:{...process.env,CABIN_PARENT:String(pid),CABIN_APP_EXE:exe,CABIN_APP_URL:url,CABIN_APP_DIR:profile,
      CABIN_APP_FROM:String(from),CABIN_APP_TO:String(to)},
  });
  return new Promise(resolve=>{
    let app, line='';
    const deadline=setTimeout(()=>{ watch.kill();resolve(null); },4500);
    watch.stdin.on('error',()=>{});
    watch.stdout.on('data',chunk=>{
      if (app) return;
      line+=chunk;
      if (!line.includes('\n')) return;
      const [id,born]=line.trim().split(' ').map(Number);
      if (!Number.isSafeInteger(id) || id<=0 || id===pid ||
          !Number.isSafeInteger(born) || born<from || born>to) return watch.kill();
      clearTimeout(deadline);
      app=Object.assign(new EventEmitter(), {
        pid:id,born,exitCode:null,killed:false,
        kill() {
          if (this.killed || this.exitCode!=null || !watch.stdin.writable) return false;
          this.killed=true;
          watch.stdin.end(Buffer.of(1));
          return true;
        },
      });
      resolve(app);
    });
    const ended=()=>{
      clearTimeout(deadline);
      if (app && app.exitCode==null) { app.exitCode=0;app.emit('exit',0); }
      resolve(null);
    };
    watch.once('error',ended);
    watch.once('exit',ended);
  });
}

export async function launchCabinWindow(url, launch=spawn, fullscreen=false, follow=followEdge) {
  const plan = windowPlan(url, fullscreen);
  if (!plan) return null;
  const root = path.resolve(os.tmpdir());
  const profile = await fs.promises.mkdtemp(path.join(root,'nether-cabin-window-'));
  let cleaned = false;
  const clean = () => {
    if (cleaned || path.dirname(path.resolve(profile))!==root ||
        !path.basename(profile).startsWith('nether-cabin-window-')) return;
    cleaned = true;
    // Only this launch's private, generated directory, never an Edge user profile.
    void fs.promises.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:250}).catch(() => {});
  };
  let child;
  const from=Date.now()-100;
  try {
    child = launch(plan.edge, [...plan.args,'--user-data-dir='+profile], {
      stdio:'ignore', shell:false, windowsHide:true,
    });
  } catch {
    clean();
    return null;
  }
  return new Promise(resolve => {
    // An unavailable runtime or a policy that rejects this launch may exit immediately.
    let started=false, done=false;
    const timer = setTimeout(() => {
      started=true;
      resolve(child);
    }, 1200);
    const ended = async (allowHandoff) => {
      if (done) return;
      done=true;
      clearTimeout(timer);
      if (!started && allowHandoff && child.pid && !child.killed) {
        try {
          const next = await follow({pid:child.pid,exe:plan.edge,url,profile,from,to:Date.now()+100});
          if (next && next.exitCode==null && !next.killed) {
            next.once('exit',clean);
            return resolve(next);
          }
        } catch { /* A successor must be positively identified. */ }
      }
      clean();
      resolve(null);
    };
    child.once('error', () => ended(false));
    child.once('exit', () => ended(true));
  });
}
