import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=process.argv[2]||fileURLToPath(new URL('../',import.meta.url));
const read=f=>fs.readFileSync(path.join(dir,f),'utf8');
const src=read('player.js');
const pop=read('popup.js');
const playPath='/en-gb/play/example-film';
const ticketKey='rtx4090.chrome.once.1';
function sandbox({gpu='NVIDIA GeForce RTX 4090',ticket={ok:true,when:Date.now(),path:playPath},nav='reload',status='usable',vendor='nvidia',browser='Windows NT Chrome/159.0',support=true,persistent=true}={}){
 const map=new Map(ticket?[[ticketKey,JSON.stringify(ticket)]]:[]);
 const video={clientWidth:2560,clientHeight:1440,videoWidth:1280,videoHeight:720,paused:false,isConnected:true,
 requestVideoFrameCallback(fn){this.next=fn}};
 const proto={fetch(){throw Error('External request')},XMLHttpRequest:class{},URL,location:{origin:'https://www.disneyplus.com',pathname:playPath},
 sessionStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},
 document:{currentScript:null,querySelectorAll:()=>[video],createElement:()=>({getContext:()=>({getExtension:()=>({}),getParameter:()=>gpu})})},
 addEventListener(){},performance:{getEntriesByType:()=>[{type:nav}]},setInterval(fn){proto.scan=fn;return 1},clearInterval(){},setTimeout(fn){proto.expire=fn;},
 MediaSource:{isTypeSupported:()=>true},
 navigator:{userAgent:browser,gpu:{requestAdapter:async()=>({info:{vendor}})},
 mediaCapabilities:{decodingInfo:async o=>({supported:support&&o.video.width===1920})},
 requestMediaKeySystemAccess:async (k,[config])=>{if (!persistent && config.sessionTypes.includes('persistent-license'))throw {name:'NotSupportedError'};assert.equal(k,'com.microsoft.playready.recommendation.3000');return {createMediaKeys:async()=>({getStatusForPolicy:async p=>p.minHdcpVersion==='2.2'?status:'unknown'})}}}};
 const realm=vm.createContext(proto);
 const run=s=>vm.runInContext(s,realm,{timeout:1000});
 run('globalThis.window=globalThis;globalThis.nativeRequest=navigator.requestMediaKeySystemAccess; globalThis.oldFetch=fetch;globalThis.oldXHR=XMLHttpRequest');
 const api=run('('+pop.slice(pop.indexOf('async function inspect'),pop.indexOf('function arm(')).trim()+')');
 const arm=run('('+pop.slice(pop.indexOf('function arm('),pop.indexOf('function stop(')).trim()+')');
 const start=()=>run(src);
 const module=(name,version)=>{proto.document.currentScript={src:'https://hiveplayer-static.bamgrid.com/artifacts/hive/'+name+'/'+version+'/all_browser_es6/'+name+'.js'}};
 function publish(version='26.16.1-piglet'){
   module('playback-service',version);
   run('window["playback-service"]={PlaybackService:class {static version='+JSON.stringify(version)+';createPlaybackSession(arg){return arg}}}');
   module('playback-session',version);
   run('window["playback-session"]={PlaybackSession: class{constructor(arg){this.options=arg}}}');
   proto.document.currentScript=null;
 }
 const create=(args='{}')=>run('new window["playback-service"].PlaybackService().createPlaybackSession('+args+')');
 const info=()=>run('window.__rtx4090Readout?.()');
 return {map,video,proto,run,inspect:hdr=>api(playPath,hdr),arm:c=>arm(playPath,c),start,publish,create,info};
}
test('package is self-contained and activation is limited to movie pages',()=>{
 const m=JSON.parse(read('manifest.json'));
 assert.equal(m.manifest_version,3);assert.deepEqual(m.permissions,['activeTab','scripting']);
 assert.equal(m.content_scripts[0].run_at,'document_start');
 for(const s of m.content_scripts)for(const match of s.matches)assert.ok(match.startsWith('https://www.disneyplus.com/')&&match.includes('/play/'));
 for(const f of [m.action.default_popup,...m.content_scripts[0].js,'popup.css','popup.js','LICENSE'])assert.ok(read(f).length>0);
 new vm.Script(pop);new vm.Script(src);
 assert.doesNotMatch(pop+src,/\bfetch\s*\(|XMLHttpRequest|sendBeacon|\.createSession\(|\.generateRequest\(|\.update\(|\.cookie\b/);
});
test('one-use trial consumes ticket and leaves ordinary loads alone',async()=>{
 const x=sandbox({ticket:null});x.start();assert.equal(x.info(),undefined);
 const check=await x.inspect();assert.ok(check.ok);assert.equal(x.arm(check),true);x.start();assert.ok(x.info());
 assert.equal(x.map.size,0);assert.equal(x.arm({...check,when:0}),false);
});
for (const [reason,opts] of Object.entries({'no ticket':{ticket:null},'expired ticket':{ticket:{path:playPath,ok:true,when:1}},'wrong video':{ticket:{path:'/play/other',ok:true,when:Date.now()}},'ordinary navigation':{nav:'navigate'},'no preflight':{ticket:{path:playPath,when:Date.now()}}})){
 test(reason+' leaves SDK untouched',()=>{const x=sandbox(opts);x.start();assert.equal(x.info(),undefined);x.publish();assert.equal(x.create().clientParameters,undefined)});
}
for (const [reason,opts] of Object.entries({'AMD renderer':{gpu:'Radeon AMD'},'different RTX':{gpu:'NVIDIA RTX 4060'},'no HDCP':{status:'output-restricted'},'hybrid GPU':{vendor:'amd'},'Edge browser':{browser:'Windows NT Chrome/159 Edg/159'},'non-Windows':{browser:'Linux Chrome/159'},'missing FHD HEVC':{support:false}})){
 test(reason+' stops before reloading',async()=>{const x=sandbox({...opts,ticket:null});const check=await x.inspect();assert.ok(check.error);assert.ok(!x.arm(check));assert.equal(x.map.size,0)});
}
test('GPU changes on reload leave native playback in place',()=>{const x=sandbox({gpu:'AMD Radeon'});x.start();x.publish();assert.equal(x.info().active,false);assert.equal(x.create().clientParameters,undefined)});
for (const version of ['26.10.0-jasmine','26.16.1-piglet','26.17.3-quake']){
 test('new session, republished service and frozen settings '+version,()=>{
 const x=sandbox();x.start();x.publish(version);x.publish(version);
 x.run('globalThis.opts=Object.freeze({clientParameters:{configOverrides:{"hive-dmp":{engine:{keep:1},session:{enableDrmPreflightCheck:true,vod:{playlistFiltering:{blockVideoFormats:["OTHER","HEVC_SDR"]}}}}}}})');
 const o=x.create('opts').clientParameters.configOverrides['hive-dmp'];
 assert.equal(o.engine.drmKeySystem,undefined);assert.equal(o.engine.keep,1);assert.equal(o.session.enableDrmPreflightCheck,true);
 const vod=o.session.vod;assert.equal(vod.playlistFiltering.maxHeight,1080);assert.equal(vod.playbackAttributesConfig.resolution.max[0],'1920x1080');
 assert.ok(vod.playlistFiltering.blockVideoFormats.includes('OTHER'));assert.ok(vod.playlistFiltering.blockVideoFormats.includes('HEVC_SDR'));
 const levels=x.run('new window["playback-session"].PlaybackSession({playbackServiceVersion:'+JSON.stringify(version)+',mediaCapabilities:{videoResolutions:["SD","HD","FHD"]}}).options.mediaCapabilities.videoResolutions');
 assert.deepEqual([...levels],['SD','HD','FHD']);assert.ok(x.info().selection);
 assert.equal(x.run('opts.clientParameters.configOverrides["hive-dmp"].engine.drmKeySystem'),undefined);
 assert.equal(x.create().clientParameters,undefined);
 assert.equal(x.run('fetch===oldFetch && XMLHttpRequest===oldXHR && navigator.requestMediaKeySystemAccess===nativeRequest'),true);
 });
}
test('unrecognized major version is unchanged',()=>{const x=sandbox();x.start();x.publish('27.0.0-future');assert.equal(x.create().clientParameters,undefined)});
for(const [version,expected] of [['26.17.3-quake',true],['26.16.1-piglet',false]]){
 test('session without current script verifies constructor version '+version,()=>{
  const x=sandbox();x.start();x.publish('26.17.3-quake');x.create();
  x.run('window["playback-session"]={PlaybackSession: class{constructor(arg){this.options=arg}}}');
  const levels=x.run('new window["playback-session"].PlaybackSession({playbackServiceVersion:'+JSON.stringify(version)+',mediaCapabilities:{videoResolutions:["SD","HD"]}}).options.mediaCapabilities.videoResolutions');
  assert.equal(levels.includes('FHD'),expected);
 });
}
test('native key system retained with HD-only starting list',()=>{
 const x=sandbox();x.start();x.publish();
 const result=x.create('{clientParameters:{configOverrides:{"hive-dmp":{engine:{drmKeySystem:"WIDEVINE"}}}}}');
 assert.equal(result.clientParameters.configOverrides['hive-dmp'].engine.drmKeySystem,'WIDEVINE');
 const levels=x.run('new window["playback-session"].PlaybackSession({playbackServiceVersion:"26.16.1-piglet",mediaCapabilities:{videoResolutions:["SD","HD"]}}).options.mediaCapabilities.videoResolutions');
 assert.deepEqual([...levels],['SD','HD','FHD']);
 assert.equal(x.info().choices,'SD, HD');
});
test('Chrome build never starts an HDR trial',async()=>{const x=sandbox({ticket:{ok:true,path:playPath,when:Date.now(),hdr:true}});x.start();assert.equal(x.info(),undefined);assert.ok(!(await x.inspect(true)).hdr);assert.ok(!read('popup.html').includes('id="hdr"'));});
test('unsupported player stops after the initial wait',()=>{const x=sandbox();x.start();x.proto.expire();x.publish();assert.equal(x.info().active,false);assert.equal(x.create().clientParameters,undefined)});
test('versioned service without a script tag can apply preferences',()=>{
 const x=sandbox();x.start();
 x.run('window["playback-service"]={PlaybackService:class {static version="26.16.1-piglet";createPlaybackSession(arg){return arg}}}');
 x.create();assert.equal(x.info().preference,true);x.proto.expire();assert.equal(x.info().active,true);
});
test('accessors are never invoked',()=>{const x=sandbox();x.start();x.publish();const r=x.create('{get clientParameters(){throw Error("unexpected read")}}');assert.ok(Object.getOwnPropertyDescriptor(r,'clientParameters').get);assert.equal(x.info().active,false)});
test('navigation to another video ends the trial',()=>{const x=sandbox();x.start();x.publish();x.proto.location.pathname='/play/next';assert.equal(x.create().clientParameters,undefined);assert.equal(x.info().active,false)});
test('FHD requires sustained presented frames and rejects stale frames, seeks and upscaling',()=>{
 const x=sandbox();x.start();x.publish();x.create();x.proto.scan();
 const frame=(w,h,t)=>x.video.next(0,{width:w,height:h,mediaTime:t});
 x.video.clientWidth=3840;x.video.clientHeight=2160;
 for(let i=0;i<150;i++)frame(1280,720,i/24);
 assert.equal(x.info().passed,false);assert.equal(x.info().current,'1280 × 720');
 for(let i=0;i<150;i++)frame(3840,2160,7);
 frame(3840,2160,44);assert.equal(x.info().passed,false);
 for(let i=0;i<125;i++)frame(1920,1080,45+i/24);
 assert.equal(x.info().passed,true);assert.equal(x.info().best,5);
 frame(1920,800,51);assert.equal(x.info().streak,0);assert.equal(x.info().current,'1920 × 800');
});
test('popup distinguishes player size from stale protected frame callback',async()=>{
 const x=sandbox();x.start();x.publish();x.create();x.proto.scan();
 x.video.next(0,{width:854,height:480,mediaTime:0});
 x.video.videoWidth=1920;x.video.videoHeight=1080;x.video.currentTime=62;
 const nodes={};const element=()=>({dataset:{},replaceChildren(){},append(){}});
 const doc={getElementById:id=>nodes[id]??=element(),createElement:element,body:element()};
 const popup=vm.createContext({document:doc,URL,setInterval(){},clearInterval(){},chrome:{
   tabs:{query:async()=>[{url:x.proto.location.origin+playPath,id:1}]},
   scripting:{executeScript:async({func})=>[{result:x.run('('+func.toString()+')()')}]}
 }});
 await vm.runInContext(pop,popup);
 assert.equal(nodes.size.textContent,'1920 × 1080');
 assert.equal(nodes.heading.textContent,'Player reports Full HD');
 assert.match(nodes.note.textContent,/kResolution/);
 assert.equal(x.info().peak,'854 × 480');
});

test('persistent support is diagnostic only and never stored with the trial',async()=>{
 for (const persistent of [true,false]) {
  const x=sandbox({persistent,ticket:null});
  const check=await x.inspect();
  assert.ok(check.ok);
  assert.equal(check.diagnostic,persistent?'HEVC supported, H.264 supported':'HEVC unsupported, H.264 unsupported');
  assert.ok(x.arm(check));
  assert.deepEqual(Object.keys(JSON.parse(x.map.get(ticketKey))).sort(),['ok','path','when']);
  x.start();x.publish();assert.equal(x.create().clientParameters.configOverrides['hive-dmp'].engine,undefined);
 }
});
