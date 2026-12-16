// Adapted from ioridev's MIT-licensed Disney+ 4KHDR Enhanced (8a6287b).
// This page-local build only adjusts player preferences. All transport, license,
// CDM, EME checks, content decryption and output handling stay in the native player.
(() => {
  'use strict';
  const ticketKey = 'rtx4090.chrome.once.1';
  const path = location.pathname;
  const onFilm = () => location.pathname === path;
  if (location.origin !== 'https://www.disneyplus.com' || !/^\/(?:[\w-]+\/)?play\/[\w-]+\/?$/.test(path)) return;
  let ticket;
  try {
    const value = sessionStorage.getItem(ticketKey);
    if (!value) return;
    sessionStorage.removeItem(ticketKey);
    ticket = JSON.parse(value);
    const age = Date.now() - ticket.when;
    if (ticket.path !== path || ticket.ok !== true || !Number.isFinite(age) || age < 0 || age > 45000 ||
        performance.getEntriesByType('navigation')[0]?.type !== 'reload') return;
  } catch { return; }
  if (ticket.hdr) return;

  const info = { stage:'Waiting for the player', sdk:'', preference:false, selection:false, choices:'', module:'Waiting',
    frames:0, streak:0, best:0, current:'', peak:'', passed:false, failure:'' };
  const report = () => ({...info, active:onFilm() && !retired});
  let retired = false;
  if (Object.hasOwn(window, '__rtx4090Readout')) return;
  Object.defineProperty(window, '__rtx4090Readout', {value:report,configurable:true});
  const original = why => { info.failure = why; retired = true; };
  addEventListener('pagehide', () => { retired = true; }, {once:true});

  // One playback document only. Never follow autoplay into a second movie.
  function active() {
    if (!onFilm()) retired = true;
    return !retired;
  }
  function nvidia() {
    let gl;
    try {
      gl = document.createElement('canvas').getContext('webgl2', {failIfMajorPerformanceCaveat:true});
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const name = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      return /NVIDIA.*RTX\s*4090\b/i.test(name) && !/amd|radeon|intel|swiftshader|warp\b/i.test(name);
    } catch {return false;}
    finally {try {gl?.getExtension('WEBGL_lose_context')?.loseContext();} catch {}}
  }
  if (!nvidia()) return original('Renderer changed. Standard playback retained.');

  // Preserve the application's own records, symbols, descriptors and unrelated values.
  function fields(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o) ||
        ![null,Object.prototype].includes(Object.getPrototypeOf(o))) throw Error('shape');
    const f = Object.getOwnPropertyDescriptors(o);
    if (Reflect.ownKeys(f).some(k=>!Object.hasOwn(f[k],'value'))) throw Error('accessor');
    return f;
  }
  function put(o = {}, changes) {
    const f = fields(o);
    for (const [k,value] of Object.entries(changes)) f[k] = f[k] ?
      {...f[k],value} : {configurable:true,enumerable:true,writable:true,value};
    return Object.create(Object.getPrototypeOf(o),f);
  }
  const get = (o,k) => o === undefined ? undefined : fields(o)[k]?.value;
  function list(v) {
    if (!Array.isArray(v) || v.length>32 || Object.getPrototypeOf(v)!==Array.prototype) throw Error('list');
    const result = [];
    for (let i=0;i<v.length;i++) {
      const item=Object.getOwnPropertyDescriptor(v,String(i))?.value;
      if (typeof item!=='string') throw Error('item');
      result.push(item);
    }
    return result;
  }
  function options(o) {
    if (!o) throw Error('missing options');
    const client=get(o,'clientParameters');
    const overrides=get(client,'configOverrides');
    const hive=get(overrides,'hive-dmp');
    const session=get(hive,'session');
    const vod=get(session,'vod');
    const filters=get(vod,'playlistFiltering');
    const attrs=get(vod,'playbackAttributesConfig');
    const min=get(filters,'minHeight');
    if (min!==undefined && (!Number.isFinite(min) || min>2160)) throw Error('min');
    const blocked=get(filters,'blockVideoFormats');
    // Keep this build SDR only.
    const formats = new Set(blocked===undefined ? [] : list(blocked));
    formats.delete('HEVC_SDR');
    for(const f of ['HEVC_HDR10','HEVC_HDR10_PLUS','HEVC_DOLBY_VISION_5','HEVC_DOLBY_VISION_8','HEVC_DOLBY_VISION_20']) formats.add(f);
    const playlistFiltering=put(filters,{maxHeight:2160,blockVideoFormats:[...formats]});
    const resolution=put(get(attrs,'resolution'),{max:['3840x2160']});
    const playbackAttributesConfig=put(attrs,{resolution});
    // Chrome can pass hardware checks while the actual Disney+ player stalls with a forced key system.
    const updated=put(hive,{session:put(session,{vod:put(vod,{playlistFiltering,playbackAttributesConfig})})});
    return put(o,{clientParameters:put(client,{configOverrides:put(overrides,{'hive-dmp':updated})})});
  }

  // Validate both the service version and the session's own playbackServiceVersion.
  // Unknown exports / mismatched versions retain the unmodified behavior.
  const seen = new WeakSet();
  let attempted=false;
  function service(ns,version) {
    const Service=ns.PlaybackService;
    if (typeof Service!=='function'||Service.version!==version) return ns;
    const proto=Service.prototype;
    const desc=Object.getOwnPropertyDescriptor(proto,'createPlaybackSession');
    if (!desc?.configurable || typeof desc.value!=='function'||seen.has(proto)) return ns;
    const create=desc.value;
    Object.defineProperty(proto,'createPlaybackSession',{...desc,value:function(...args){
      if (!active()||attempted) return Reflect.apply(create,this,args);
      let next;
      try {next=options(args[0]);}
      catch {original('Unrecognized player options. Standard playback retained.');return Reflect.apply(create,this,args);}
      attempted=true;
      info.sdk=version;
      info.preference=true;
      info.stage='Requested up to 2160p SDR';
      try {
        const result=Reflect.apply(create,this,[next,...args.slice(1)]);
        if (result instanceof Promise) result.catch(()=>original('Player rejected the trial. Reload normally.'));
        return result;
      } catch(e) {original('Session failed. Reload normally.');throw e;}
    }});
    seen.add(proto);
    info.sdk=version;
    info.stage='Player found';
    return ns;
  }
  function session(ns,version) {
    const descriptors=Object.getOwnPropertyDescriptors(ns);
    const entry=descriptors.PlaybackSession;
    if (!entry || entry.set) return ns;
    const Native=ns.PlaybackSession;
    if (typeof Native!=='function'||!Native.prototype) return ns;
    info.module='Loaded';
    let used=false;
    const wrapped=new Proxy(Native,{construct(target,args,newTarget){
      if (active() && attempted && !used && (!version || info.sdk===version)) {
        used=true;
        info.module='Session';
        try {
          const opts=args[0];
          if (get(opts,'playbackServiceVersion')!==info.sdk) throw Error('version');
          const caps=get(opts,'mediaCapabilities');
          const levels=list(get(caps,'videoResolutions'));
          if (!levels.includes('HD') || !levels.every(x=>['SD','HD','FHD','UHD'].includes(x)) ||
              new Set(levels).size!==levels.length) throw Error('selection');
          info.choices=levels.join(', ');
          // Only add the locally tested UHD size to this session's adaptive choices.
          // Never replace browser capability APIs or change any protection attributes.
          if (!levels.includes('UHD')) {
            const mediaCapabilities=put(caps,{videoResolutions:[...new Set([...levels,'FHD','UHD'])]});
            args=[put(opts,{mediaCapabilities}),...args.slice(1)];
          }
          info.selection=true;
        } catch {info.stage='Player kept its own quality list';}
      }
      return Reflect.construct(target,args,newTarget);
    }});
    descriptors.PlaybackSession=entry.get?{...entry,get:()=>wrapped}:{...entry,value:wrapped};
    return Object.create(Object.getPrototypeOf(ns),descriptors);
  }
  function watch(name,adapt) {
    if (Object.hasOwn(window,name)) return;
    let value;
    Object.defineProperty(window,name,{configurable:true,enumerable:true,get:()=>value,set(ns){
      value=ns;
      if (!active() || !ns) return;
      try {
        const valid=v=>typeof v==='string' && /^26\.\d{1,3}\.\d{1,3}-[\w-]{1,50}$/.test(v);
        if (name==='playback-service') {
          const v=ns.PlaybackService?.version;
          if (valid(v)) value=adapt(ns,v);
          return;
        }
        info.module='Published';
        const src=document.currentScript?.src;
        if (!src) {value=adapt(ns,null);return;}
        const url=new URL(src);
        const parts=url.pathname.split('/');
        const version=parts[4];
        if (url.origin!=='https://hiveplayer-static.bamgrid.com' || url.username || url.password ||
            !valid(version) || !url.pathname.startsWith('/artifacts/hive/'+name+'/'+version+'/') ||
            !url.pathname.endsWith('/'+name+'.js')) return;
        value=adapt(ns,version);
      } catch {info.stage='Unknown player build. No changes applied to this module.';}
    }});
  }
  try { watch('playback-session',session);watch('playback-service',service); }
  catch {original('Player exports unavailable. Reload normally.');}

  // Playback evidence comes from presented frames, not manifest metadata or display size.
  let video=null, token=0, prev=null, highSince=null, peakWidth=0;
  function track(v,id) {
    if (!active() || id!==token || !v?.isConnected || !v.requestVideoFrameCallback) return;
    v.requestVideoFrameCallback((_,m)=>{
      if (!active() || id!==token || !v.isConnected) return;
      const t=m.mediaTime, w=m.width, h=m.height;
      info.frames++;
      info.current=w+' × '+h;
      if (w>peakWidth) {peakWidth=w;info.peak=info.current;}
      const uhd=w>=3840 && h>=1500;
      if (!uhd || prev===null || !(t>prev && t-prev<1)) highSince=null;
      if (uhd && highSince===null) highSince=t;
      info.streak=highSince===null?0:Math.floor(t-highSince);
      info.best=Math.max(info.best,info.streak);
      if (info.streak>=5) info.passed=true;
      prev=t;
      track(v,id);
    });
  }
  function scan() {
    if (!active()) {clearInterval(tick);return;}
    const area=v=>v.clientWidth*v.clientHeight;
    const v=[...document.querySelectorAll('video')].filter(x=>area(x)>0 && !x.paused)
      .sort((a,b)=>area(b)-area(a))[0];
    if (v && v!==video) {
      video=v;prev=null;highSince=null;info.streak=0;
      track(v,++token);
    }
    if (video?.error) {info.failure='Video error '+video.error.code+'. Reload normally.';}
  }
  const tick=setInterval(scan,600);
  setTimeout(()=>{
    if (active() && !info.preference) original('No compatible Disney+ player session found. Reload normally.');
  },45000);
})();
