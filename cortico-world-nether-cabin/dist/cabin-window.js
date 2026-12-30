import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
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

export async function launchCabinWindow(url, launch=spawn, fullscreen=false) {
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
    const timer = setTimeout(() => {
      resolve(child);
    }, 700);
    const ended = () => {
      clearTimeout(timer);
      clean();
      resolve(null);
    };
    child.once('error', ended);
    child.once('exit', ended);
  });
}
