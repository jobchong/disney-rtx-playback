"""Run with Python 3. Serves a single local page, then closes the local listener."""
import http.server
import sys
import time
import webbrowser

PAGE = r"""<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>4K display check</title>
<style>
*{box-sizing:border-box}body{font:16px/1.55 system-ui;margin:0;background:#101820;color:#eaf3f9}main{max-width:780px;margin:auto;padding:clamp(20px,6vw,60px) 20px}
small{font:600 12px system-ui;color:#77e4c3;letter-spacing:.13em}h1{letter-spacing:-.04em;font-size:clamp(32px,5vw,46px);margin:12px 0 4px}
p{color:#bbcad6;margin:6px 0 24px}section{padding:20px 24px;border:1px solid #354452;border-radius:16px;background:#192631}
#summary{font-size:20px;font-weight:600}button{cursor:pointer;font:bold 15px system-ui;color:#082f27;background:#77e4c3;border:0;border-radius:10px;padding:12px 20px}button:disabled{opacity:.6;cursor:progress}
table{border-collapse:collapse;width:100%;margin:14px 0 22px}th,td{text-align:left;padding:14px 4px;border-bottom:1px solid #354452}th{color:#a5b8ca;font-size:13px}td{font-variant-numeric:tabular-nums}
[data-result=usable]{color:#77e4c3}[data-result=output-restricted],[data-result=output-downscaled]{color:#ffc383}
h2{font-size:19px;margin:26px 0 4px}footer{font-size:14px;color:#92a8b9}a{color:#92dffc}
@media(max-width:520px){section{padding:14px}th,td{font-size:13px}td:first-child{width:41%}}
</style>
<main>
<small>VIDEO &nbsp; / &nbsp; WINDOWS</small>
<h1>4K display check</h1>
<p>Test how Chrome or Edge handles protected video on your current displays. This page requests no movie, account details or streaming license.</p>
<section><div id="summary" role="status">Ready to test</div>
<table><thead><tr><th>Playback mode</th><th>HDCP 1.4</th><th>HDCP 2.2</th></tr></thead><tbody id="results"></tbody></table>
<button id="run" type="button">Run again</button></section>
<h2>Compare your displays</h2>
<p>If you have multiple monitors, start with all of them connected. Then test each monitor on its own in the same browser. After changing connections, wait for the picture to settle and run the check again. If a result changes from Restricted to Usable, the display setup affects that playback mode.</p>
<h2>What the results mean</h2>
<p>Usable means the browser reports that the output meets the tested protection level. Restricted means it does not currently clear that check. Unavailable means the browser could not test that mode. A pass does not unlock 4K or measure the stream from Disney+ or Prime Video.</p>
<footer>Use Run again to repeat the test. To reopen the page, run the Python file again. Uses the browser’s <a href="https://developer.mozilla.org/en-US/docs/Web/API/MediaKeys/getStatusForPolicy" target="_blank" rel="noreferrer">HDCP policy check</a>. Results stay on this page.</footer>
</main>
<script>
const button=document.querySelector('#run'), msg=document.querySelector('#summary'), body=document.querySelector('#results');
const names={'output-restricted':'Restricted','output-downscaled':'Downscaled',usable:'Usable'};
const tests=[
 ['PlayReady hardware · HEVC','com.microsoft.playready.recommendation.3000','hvc1.1.6.L153.B0','3000'],
 ['Widevine software · AVC','com.widevine.alpha','avc1.640028','SW_SECURE_DECODE']
];
async function test([label,system,codec,robustness]){
 const row=body.insertRow();row.insertCell().textContent=label;
 const cells=[row.insertCell(),row.insertCell()];cells.forEach(c=>c.textContent='Checking…');
 const result=['',''];
 async function query(){
 const access=await navigator.requestMediaKeySystemAccess(system,[{initDataTypes:['cenc'],videoCapabilities:[{contentType:'video/mp4; codecs="'+codec+'"',robustness}],sessionTypes:['temporary']}]);
 const keys=await access.createMediaKeys();
 for (const [i,minHdcpVersion] of ['2.2','1.4'].entries()){
 try{result[1-i]=await keys.getStatusForPolicy({minHdcpVersion})}catch{}
 }}
 let timer;
 try{await Promise.race([query(),new Promise(resolve=>{timer=setTimeout(resolve,35000)})])}catch{}finally{clearTimeout(timer)}
 cells.forEach((c,i)=>{c.dataset.result=result[i];c.textContent=names[result[i]]||'Unavailable';c.title=result[i]||'Browser did not return a policy result'});
 return result[1];
}
async function run(){
 button.disabled=true;body.replaceChildren();msg.textContent='Checking output protection…';
 const results=await Promise.all(tests.map(test));
 const ok=results.filter(x=>x==='usable').length;
 msg.textContent=ok?'HDCP 2.2 usable in '+ok+' of 2 modes':results.every(x=>x==='output-restricted')?'HDCP 2.2 restricted in both modes':results.some(x=>names[x])?'No tested mode cleared HDCP 2.2':'Check unavailable in this browser';
 button.disabled=false;
}
button.addEventListener('click',run);run();
</script>
</html>
""".encode("utf-8")


class Page(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != "/" or self.headers.get("Host") != self.server.host:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(PAGE)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(PAGE)
        self.server.loaded = True

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Page) as server:
        server.timeout = 0.3
        server.loaded = False
        server.host = "127.0.0.1:" + str(server.server_port)
        url = "http://" + server.host + "/"
        print("Open in Chrome or Edge within 90 seconds", url, flush=True)
        if "--no-open" not in sys.argv:
            webbrowser.open_new_tab(url)
        deadline = time.monotonic() + 90
        while not server.loaded and time.monotonic() < deadline:
            server.handle_request()
