import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolveDuoStageDir } from './duo-stage.mjs';
import cabin from '../cortico-world-nether-cabin/dist/world.js';
import { startPreviewPair } from './preview-pair.mjs';
import { startPreviewCouncil } from './preview-council.mjs';
import { loopbackHttp } from '../cortico-world-nether-cabin/dist/loopback-url.js';
import { launchCabinWindow, windowPlan } from '../cortico-world-nether-cabin/dist/cabin-window.js';

function openBrowserUrl(rawUrl) {
  const safe = loopbackHttp(rawUrl);
  if (!safe || process.platform !== 'win32' || !process.env.SystemRoot) return Promise.resolve(false);
  return new Promise((resolve) => {
    const child = spawn(path.join(process.env.SystemRoot, 'explorer.exe'), [safe.href], {
      windowsHide: true,
      shell: false,
      stdio: 'ignore',
    });
    child.once('error', () => resolve(false));
    child.once('spawn', () => {
      child.unref();
      resolve(true);
    });
  });
}

const desktop = process.argv.includes('--desktop');
const paired = process.argv.includes('--paired');
const opening = process.argv.includes('--open');
const checking = process.argv.includes('--check');
const meeting = process.argv.includes('--council-demo');
const browserOnly = process.argv.includes('--browser');
const fullscreen = process.argv.includes('--fullscreen');
if (fullscreen && (desktop || browserOnly || process.argv.includes('--window'))) {
  throw Error('全屏木屋请单独使用 --fullscreen，可加 --council-demo。');
}
if (browserOnly && process.argv.includes('--window')) throw Error('请只选 --window 或 --browser。');
const figureIds = process.argv.find(arg => arg.startsWith('--figures='))?.slice('--figures='.length).split(',');
const stageDir = !desktop && resolveDuoStageDir({ allowSibling: paired || !!figureIds });
if (figureIds && !stageDir) throw Error('选形象需要配套舞台，请设置 DUO_STAGE_DIR 并使用进屋或全屏试玩。');
if (paired && !stageDir) throw Error('请先设置 DUO_STAGE_DIR 或在试玩目录里放入配套舞台。');
const world = cabin.create({cfg:{port:0,enabled:true},openBrowser:openBrowserUrl});
let demo, council, app, stopped = false;
export async function stop() {
  if (stopped) return;
  stopped = true;
  if (app && app.exitCode==null) app.kill();
  try { await demo?.stop(); } finally { if (council) await council.stop(); else await world.stop(); }
}

export let url;
try {
  if (meeting) {
    council=await startPreviewCouncil(world,{delay:checking?5:1960,stagePort:()=>demo?.stage?.actualPort});
    console.log('双宠商量演示使用模拟回复，不连接真实模型或聊天记忆。');
  } else await world.start();
  if (stageDir && (figureIds || paired || (!fullscreen && process.env.DUO_STAGE_DIR))) {
    const native = process.env.COOPANION_DESKTOP_PET_WEB;
    demo = await startPreviewPair({
      world, stageDir, native, figureIds, setConsole:council?.setConsole || (port => { world.opts.cfg.consolePort = port; }),
      onOpen:opening && !checking ? openBrowserUrl : null,
    });
    await world.refreshLink();
    await demo.stage.stepTwilightWatcher();
  }
  url = paired ? demo.providerWorld.stageUrl() : new URL(desktop?'/desktop':'/cabin',world.status().openUrl).href;
  if (checking) {
    const response = await fetch(url);
    await response.body?.cancel();
    if (!response.ok) throw Error('试玩页面加载失败。');
    if (fullscreen) {
      const target = new URL('/cabin-fullscreen',world.status().openUrl).href;
      const plan = windowPlan(target,true);
      if (!plan?.args.includes('--start-fullscreen') || !plan.args.includes('--app='+target)) {
        throw Error('需要 Windows 和 Microsoft Edge 才能打开全屏桌面。');
      }
      console.log('PASS fullscreen plan (no launch)');
    } else if (!paired && !browserOnly) {
      const plan = windowPlan(url);
      if (plan && !plan.args.includes('--app='+url)) throw Error('试玩窗口地址不匹配。');
      console.log('Window check (no launch):', plan ? 'Edge app' : 'browser fallback');
    }
    if (figureIds && !paired) {
      await world.enter();
      const room = await fetch(new URL('/api/cabin-meta',url),{headers:{authorization:'Bearer '+world.server.authToken}});
      const {pets} = await room.json();
      if (!['host','guest'].every((role,i) => pets?.[role]?.art && pets[role].figure === figureIds[i])) {
        throw Error('木屋未接到所选形象。');
      }
      console.log('PASS figures',...figureIds);
    }
    if (paired) {
      const result = await world.enter();
      if (result.visitors !== 2 || !demo.stage.stateSnapshot().cabinDoor) throw Error('双宠来访验证失败。');
      await demo.stage.recallTwilightRole({role:'host'});
    } else if (desktop) {
      await world.desktopAction('stow');
      await world.desktopAction('recall');
    }
    if (meeting && !paired) {
      const call=async (method,body)=>{
        const res=await fetch(new URL('/api/cabin/'+method,url),{method:'POST',headers:{
          'content-type':'application/json','x-cabin-token':world.server.authToken,
          'x-cabin-visit':String(world.server.visit),
        },body:JSON.stringify(body)});
        if (!res.ok) throw Error('未能验证木屋商量入口。');
        return res.text();
      };
      await call('enter',{});
      const stream=await call('council',{styles:['hearth','garden','watch']});
      if (JSON.parse(stream.trim().split('\n').at(-1)).plan?.style!=='garden') throw Error('商量演示未完成。');
      console.log('PASS council demo');
    }
    console.log('PASS',paired?'paired':desktop?'desktop':'room');
    await stop();
  } else if (fullscreen) {
    const result = await world.open({fullscreen:true});
    if (!result.opened || !result.fullscreenOpen) throw Error('全屏木屋未能启动。');
    console.log('全屏木屋 · 切走后继续自主玩耍。点「切回工作」最小化，按 Alt+Tab 切回来。');
    console.log('本次试玩仅在内存中保存。按 Esc、点回程门或关闭窗口结束试玩。');
    world.fullscreen.session.child.once('exit', () => void stop());
    for (const name of ['SIGINT','SIGTERM']) process.once(name, () => void stop());
  } else if (opening || import.meta.url === pathToFileURL(process.argv[1] || '').href) {
    console.log(paired ? '双门联动试玩 · 点击紫色地狱门进屋，点击暮色水池收容。' :
      desktop ? '独立桌面试玩 · 点击地狱门或拖动宠物穿门，进屋按 C 一起玩。' : '木屋之夜 · 按 G 去客厅，C 打开陪伴，Esc 返回。');
    console.log('使用临时内存存档，关闭本窗口或按 Ctrl+C 结束。不会更改日用配置。');
    if (!paired) console.log(url);
    if (opening && !paired && !browserOnly) {
      app = await launchCabinWindow(url).catch(() => null);
      if (app) {
        console.log('已启动独立试玩窗口。关闭窗口后试玩结束。');
        app.once('exit', () => void stop());
      }
    }
    if (opening && !app && !(await openBrowserUrl(url))) {
      if (paired) throw Error('系统浏览器打开失败，请用 Windows 启动试玩。');
      console.log('请复制上方地址到浏览器打开。');
    }
    for (const name of ['SIGINT','SIGTERM']) process.once(name, () => void stop());
  }
} catch (error) {
  await stop();
  throw error;
}
