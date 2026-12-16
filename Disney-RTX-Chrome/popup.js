'use strict';
const el = id => document.getElementById(id);
const run=el('run'), reset=el('reset');
let tab, path, timer, reading=false;

function say(heading,message,note='',kind='') {
  el('heading').textContent=heading;el('message').textContent=message;
  el('note').textContent=note;document.body.dataset.kind=kind;
}
function row(label,value) {
  const key=document.createElement('dt'),val=document.createElement('dd');
  key.textContent=label;val.textContent=value;el('rows').append(key,val);
}
async function execute(func,args=[],world='ISOLATED') {
  const [call]=await chrome.scripting.executeScript({target:{tabId:tab.id},world,func,args});
  if (!call || call.result===undefined) throw Error('Tab unavailable');
  return call.result;
}
function snapshot() {
  if (location.origin!=='https://www.disneyplus.com') return null;
  const areas=v=>v.clientWidth*v.clientHeight;
  const v=[...document.querySelectorAll('video')].filter(x=>areas(x)>0 && x.videoWidth>0)
    .sort((a,b)=>Number(a.paused)-Number(b.paused)||areas(b)-areas(a))[0];
  const state=window.__rtx4090Readout?.();
  return {path:location.pathname, observed:v?v.videoWidth+' × '+v.videoHeight:'',state,
    elapsed:v?Math.floor(v.currentTime):null,paused:v?.paused??true};
}
async function inspect(expected) {
  if (location.origin!=='https://www.disneyplus.com' || location.pathname!==expected)
    return {error:'Open the movie again.'};
  if (/\b(?:Edg|OPR)\/\d+/.test(navigator.userAgent)||!/\bChrome\/\d+/.test(navigator.userAgent)||!/Windows NT/.test(navigator.userAgent))
    return {error:'This trial requires Google Chrome on Windows.'};
  let gl;
  try {
    gl=document.createElement('canvas').getContext('webgl2',{failIfMajorPerformanceCaveat:true});
    const ext=gl?.getExtension('WEBGL_debug_renderer_info');
    const model=ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
    if (!/NVIDIA.*RTX\s*4090\b/i.test(model)||/amd|radeon|intel|swiftshader|warp\b/i.test(model))
      return {error:'Chrome did not report an NVIDIA RTX 4090 renderer. No trial started.'};
  } catch {return {error:'Unable to identify the renderer.'};}
  finally {try {gl?.getExtension('WEBGL_lose_context')?.loseContext();} catch {}}

  let phase='GPU selection';
  try {
    for (const powerPreference of ['high-performance','low-power']) {
      const adapter=await navigator.gpu.requestAdapter({powerPreference});
      if (adapter?.info?.vendor?.toLowerCase()!=='nvidia'||adapter.isFallbackAdapter||adapter.info.isFallbackAdapter)
        return {error:'Chrome could not confirm an NVIDIA-only graphics path.'};
    }
    phase='1080p HEVC decoding';
    const contentType='video/mp4; codecs="hvc1.1.6.L123.B0"';
    const video={contentType,width:1920,height:1080,framerate:24,bitrate:8000000};
    if (!MediaSource.isTypeSupported(contentType)) return {error:'HEVC playback is unavailable in this tab.'};
    const caps=await navigator.mediaCapabilities.decodingInfo({type:'media-source',video});
    if (!caps.supported) return {error:'Chrome declined the 1920 × 1080 HEVC decoding check.'};
    phase='hardware PlayReady';
    const access=await navigator.requestMediaKeySystemAccess('com.microsoft.playready.recommendation.3000',
      [{initDataTypes:['cenc'],sessionTypes:['temporary'],videoCapabilities:[{contentType,robustness:'3000'}]}]);
    // Capability query only. Do not open a persistent session or request a license.
    const tests=[];
    for (const [kind,codec] of [['HEVC',contentType],['H.264','video/mp4; codecs="avc1.640028"']]) {
      try {
        await navigator.requestMediaKeySystemAccess('com.microsoft.playready.recommendation.3000',
          [{initDataTypes:['cenc'],sessionTypes:['persistent-license'],persistentState:'required',videoCapabilities:[{contentType:codec,robustness:'3000'}]}]);
        tests.push(kind+' supported');
      }catch(e){tests.push(kind+(e.name==='NotSupportedError'?' unsupported':' unknown'));}
    }
    const keys=await access.createMediaKeys();
    phase='HDCP 2.2';
    const status=await keys.getStatusForPolicy({minHdcpVersion:'2.2'});
    if (status!=='usable') return {error:'HDCP 2.2 status: '+status+'. Check the display connection and try again.'};
    if (location.pathname!==expected) return {error:'The video changed during the check.'};
    return {ok:true,diagnostic:tests.join(', '),when:Date.now(),path:expected};
  } catch {return {error:'Chrome could not confirm '+phase+'. Standard playback is unchanged.'};}
}
function arm(expected,check) {
  const key='rtx4090.chrome.once.1';
  if (location.origin!=='https://www.disneyplus.com'||location.pathname!==expected) return false;
  sessionStorage.removeItem(key);
  if (check) {
    if (!check.ok || check.path!==expected || Date.now()-check.when>30000) return false;
    sessionStorage.setItem(key,JSON.stringify({ok:true,path:expected,when:check.when}));
  }
  return true;
}
function stop(message) {
  clearInterval(timer); run.hidden=true;
  say('Check unavailable',message,'Reload the page to return to the standard player.','warning');
}
async function refresh() {
  if (reading) return;
  reading=true;
  try {
    const data=await execute(snapshot,[],'MAIN');
    if (!data || data.path!==path) return stop('The tab changed. Reopen this panel on a playing title.');
    const s=data.state;
    el('panel').hidden=false;
    el('size').textContent=data.observed||s?.current||'Waiting for video';
    el('rows').replaceChildren();
    if (!s) {
      row('Target','Up to 1080p SDR');row('Mode','Standard playback');
      if (run.hidden) {
        say('Test Full HD','Check compatibility before requesting 1080p. Chrome reached 720p in our test.',
          'Unofficial trial for Chrome. Disney+ can still limit the stream. Save open work before testing.');
        run.hidden=false;
      }
      return;
    }
    run.hidden=true;reset.hidden=false;
    row('Player version',s.sdk||'Waiting');
    row('Initial options',s.choices||s.module||'Unknown');
    row('DRM selection','Automatic');
    row('Quality request',s.preference?'Up to 1080p':'Not applied');
    row('FHD option',s.selection?'Included':'Unconfirmed');
    row('Frame callbacks',String(s.frames));
    row('Peak callback size',s.peak||'—');
    row('Playback',data.paused?'Paused':'Playing');
    row('Longest FHD run',s.best+' seconds');
    if (s.failure || !s.active) say('Trial stopped',s.failure||'The title changed. Reload to clear the trial.','','warning');
    else if (s.passed) say('1080p frames observed','At least five seconds of moving 1920 × 1080 or larger video were presented. The current size can still change.','','success');
    else if (data.observed && !data.paused && Number.parseInt(data.observed,10)>=1920 && Number(data.observed.split(' × ')[1])>=1080)
      say('Player reports Full HD','Confirm the active decoder size in chrome://media-internals.','Check kResolution while the movie is playing.');
    else say(s.preference?'1080p unconfirmed':'Trial loaded',s.stage+'.','Protected video can keep reporting its starting size. For the decoder resolution, open chrome://media-internals and check kResolution on the active Disney+ player.');
  } catch {stop('The player is reloading or access was lost. Reopen the panel.');}
  finally {reading=false;}
}
async function reload(check) {
  clearInterval(timer);
  try {
    if (!await execute(arm,[path,check])) throw Error();
    await chrome.tabs.reload(tab.id);
    window.close();
  } catch {stop('The tab changed or the check expired. Reopen the panel.');}
}
run.onclick=async()=>{
  if (run.disabled) return;
  run.disabled=true;
  run.textContent='Checking…';
  say('Checking this display','Testing the renderer, HEVC, hardware PlayReady and HDCP 2.2.','Keep this panel open.');
  let expiry;
  try {
    const check=await Promise.race([execute(inspect,[path]),new Promise((_,reject)=>{expiry=setTimeout(reject,40000);})]);
    if (!check?.ok) {
      say('Trial unavailable',check?.error||'Compatibility check failed.','','warning');
      run.textContent='Check again';
      return;
    }
    say('Temporary PlayReady passed','Persistent PlayReady · '+check.diagnostic+'.',
      'Automatic selection reached 720p in testing. Refresh the tab to end the trial.');
    run.textContent='Reload and request 1080p SDR';
    run.onclick=()=>reload(check);
  } catch {
    say('Check incomplete','No changes applied. Try again with the movie paused.','','warning');
    run.textContent='Check again';
  } finally {clearTimeout(expiry);run.disabled=false;}
};
reset.onclick=()=>reload(null);
(async()=>{
  [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if (!tab?.url || !/^https:\/\/www\.disneyplus\.com\/(?:[\w-]+\/)?play\/[\w-]+\/?(?:[?#]|$)/.test(tab.url)) {
    say('Open a Disney+ movie','Start an included HD title in Google Chrome, then open this panel from that tab.','No trial is running on this page.');
    return;
  }
  path=new URL(tab.url).pathname;
  timer=setInterval(refresh,1200);
  await refresh();
})().catch(()=>stop('Please reopen this panel from a Disney+ movie.'));
