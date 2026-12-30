import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { NetherCabinWorld } from '../cortico-world-nether-cabin/dist/world.js';
import { windowPlan } from '../cortico-world-nether-cabin/dist/cabin-window.js';

const defaultDirectory=()=>join(process.env.LOCALAPPDATA || join(homedir(),'.local','share'),'NetherCabin','Windbell');

// A per-save OS handle, released on exit even after a crash. There is no
// persistent PID file to delete, no network listener and no commands on it.
async function holdSave(directory) {
  const windows=process.platform==='win32';
  const name=createHash('sha256').update(windows?directory.toLowerCase():directory).digest('hex').slice(0,24);
  const endpoint=windows?'\\\\.\\pipe\\nether-cabin-'+name:join(tmpdir(),'nether-cabin-'+name+'.sock');
  const lock=createServer(socket=>socket.destroy());
  lock.listen({path:endpoint,exclusive:true});
  await once(lock,'listening');
  return ()=>new Promise(done=>lock.close(done));
}

// This entry point never starts the extension host, watches a console, or
// borrows real desktop pets. The browser, simulation and save format are shared.
export async function startLocalGame({directory=defaultDirectory(),fullscreen=false,launch=true,
  launchWindow,launchFullscreen}={}) {
  const localSaveDir=resolve(directory);
  const release=await holdSave(localSaveDir);
  const world=new NetherCabinWorld({
    localSaveDir, cfg:{enabled:true,port:0,displayName:'猫猫',guestName:'小鲸鱼',defaultDuo:true},
    openBrowser:async()=>false,launchWindow,launchFullscreen,
  });
  let stopping;
  const close=()=>stopping??=world.stop().finally(release);
  try {
    // The server's strict first read validates the save and makes the
    // pre-ridge copy while holdSave is held, before opening a game window.
    const result=await world.open({launch,window:true,requireWindow:true,fullscreen});
    const child=fullscreen?world.fullscreen.session?.child:world.appWindow?.child;
    if (launch && (!result.opened || !child)) throw Error('未能创建独立窗口。');
    return {world,child,close};
  } catch (error) {
    await close();
    throw error;
  }
}

async function main(args) {
  if (args.some(arg=>!['--check','--fullscreen'].includes(arg))) throw Error('未知选项');
  const fullscreen=args.includes('--fullscreen'),check=args.includes('--check');
  const game=await startLocalGame(check?
    {launch:false,directory:join(tmpdir(),'windbell-check-'+randomUUID())}:{fullscreen});
  const {world,child}=game;
  try {
    if (check) {
      const url=world.server.openUrl();
      const [page,meta]=await Promise.all([fetch(url),fetch(new URL('/api/cabin-meta',url),
        {headers:{'x-cabin-token':world.server.authToken}})]);
      if (!page.ok || !(await page.text()).includes('data-local-game="true"') ||
          !meta.ok || (await meta.json()).council!=='off' || world.link.mode!=='standalone' ||
          world.server.dataDir || !windowPlan(fullscreen?new URL('/cabin-fullscreen',url).href:url,fullscreen)) {
        throw Error('本地窗口检查未通过。');
      }
      console.log('风铃平原就绪 · 独立存档 · 双宠 · 无模型连接');
      return;
    }
    if (child.exitCode==null && !child.killed) await once(child,'exit');
    // pagehide can reach loopback slightly after the window has disappeared.
    await delay(720);
  } finally { await game.close(); }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error=>{
    console.error(error.code==='EADDRINUSE'?'风铃平原已经打开了，请用 Alt+Tab 切回，或关闭原窗口后重试。':
      error.code==='INVALID_SAVE'?'存档无法读取。已保留 windbell.json 原文件，请先备份并检查。':
      error.code==='BACKUP_FAILED'?'旧存档备份失败。已保留 windbell.json，请检查存档目录中的 windbell.before-ridge.json 和可用空间。':
      '风铃平原未能启动，请检查 Edge、Node.js 22.18 以上版本和本地存档目录。');
    process.exitCode=1;
  });
}
