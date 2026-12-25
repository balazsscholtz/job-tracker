import re, json, base64, io
src = open('/home/user/jt/index.html').read()
s = src
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:90],s.count(a)); s=s.replace(a,b)

# --- look: black / grey / white theme always ---
rep(':root[data-theme="dark"]{', ''':root[data-theme="dark"]{
  --bg:#000; --surface:#141414; --sunk:#0a0a0a; --ink:#f2f2f2; --muted:#a0a0a0; --line:#333;
  --accent:#e6e6e6; --accent-ink:#000; --oak:#bdbdbd; --good:#9ad3a8; --warn:#e6c36a; --bad:#f08f7e; color-scheme:dark}
:root[data-theme="unused"]{''')

# --- offline photo store ---
rep('function photoSrc(p){ return p.url || (p.assetId ? "/_blob/"+p.assetId : p.dataUrl || ""); }',
    'function photoSrc(p){ return (p.assetId && window.__blobs[p.assetId]) || p.dataUrl || ""; }')
rep('(async () => { try { if (window.claude && window.claude.use) assetsApi = await window.claude.use("assets"); } catch(e){ assetsApi = null; } })();',
    'assetsApi = window.__offAssets;')

rep("const cv = scaleToCanvas(im, 2400); doc.w = cv.width; doc.h = cv.height;", "const cv = scaleToCanvas(im, 1600); doc.w = cv.width; doc.h = cv.height;")
rep("const up = await assetsApi.upload(await toBlob(cv, 0.85));", "const up = await assetsApi.upload(await toBlob(cv, 0.8)); cv.width = cv.height = 1;")
rep('<span class="status" id="syncStatus">Connecting…</span>', '<span class="status" id="syncStatus">Connecting…</span> <span class="status" id="drvBadge" style="--c:var(--warn)" hidden></span>')
rep("Start with the client's name, or let Claude read the quote or project document for you.", "Start with the client's name. Everything stays on this iPad until you sync it to Google Drive.")
rep('<p class="note" style="margin:0" id="layIntro">Claude reads your marked-up photos, survey notes and requirements and draws a first layout of each wall with the furniture. Check every size before you use it.</p>',
 '<p class="note" style="margin:0" id="layIntro">Sends this job to your Drive and asks Claude for a layout: a black-and-white line drawing of each wall with your sizes, a 3D view and suggestions for the client. Claude works on it from your laptop and sends it to your phone.</p><label class="f">Anything Claude should know? (optional)<input id="reqNote" placeholder="e.g. client wants drawers on the left, mirror door"></label><div class="actions"><button class="btn" id="reqLay">Ask Claude for a layout</button><span class="note" id="reqState" style="margin:0"></span></div>')

rep('function saveLocal(){ try { localStorage.setItem(LS_KEY, JSON.stringify(L)); } catch(e){ toast("Could not save on this device. Save a backup."); } }',
    'function saveLocal(){ try { localStorage.setItem(LS_KEY, JSON.stringify(L)); } catch(e){ toast("Could not save on this device. Save a backup."); } if (window.__onLocalSave) window.__onLocalSave(); }')
rep('<span class="status" id="drvBadge" style="--c:var(--warn)" hidden></span>', '<span class="status" id="drvBadge" style="--c:var(--warn)" hidden></span> <button type="button" id="drvTop" class="drvtop todo">● On iPad only · Sync</button>')
rep('/* layout */', '.drvtop{font:600 13px var(--body);border-radius:999px;padding:5px 12px;border:1px solid;cursor:pointer;margin-left:4px}\n.drvtop.todo{background:#e6c36a;color:#000;border-color:#e6c36a}\n.drvtop.ok{background:transparent;color:#9ad3a8;border-color:#3d5a45}\n.drvtop.busy{background:transparent;color:#ddd;border-color:#555}\n/* layout */')
rep("Drag along what you measured, then type the number. Drag an end to adjust it, tap the line to change the size", "Drag along it, type the number. Drag an end to adjust, tap the line to edit")
# --- init: wait for photos, iPad wording ---
rep('''    b.innerHTML = "<b>Saved on this device only.</b> Open the tracker from its claude.ai link while signed in to keep it in sync between your phone and computer.";''',
    '''    b.innerHTML = "<b>Saved on this iPad.</b> Works without internet. When you have Wi-Fi, use <b>Sync to Google Drive</b> in Job details.";''')
rep('''    setStatus("Saved on this device only", "var(--warn)");''','''    setStatus("Saved", "var(--muted)");''')
rep('''showView(tab);
init();
})();''','''showView(tab);
window.__blobReady.then(init, init);
// ---------- Google Drive sync ----------
DRV.setup({snapshotFor, photosFor, renderMarked, toBlob, toast, jobs: () => L.jobs || {}, slug});
function snapshotFor(jid){
  const one = col => Object.entries(L[subPath(col, jid)]||{}).map(([id,d]) => Object.assign({id}, d));
  return {app:"job-tracker", version:1, exportedAt:new Date().toISOString(), job:Object.assign({}, L.jobs[jid]), tasks:one("tasks"), costs:one("costs"), hours:one("hours"), payments:one("payments"), photos:one("photos"), layouts:one("layouts")};
}
function photosFor(jid){ return Object.entries(L[subPath("photos", jid)]||{}).map(([id,d]) => Object.assign({id}, d)); }
})();''')

rep("window.__blobReady.then(init, init);", """window.__blobReady.then(init, init);
$("reqLay").onclick = async () => {
  const j = job(); if (!j) return;
  const d = jobData(j); d.layoutRequest = {at: new Date().toISOString(), note: $("reqNote").value.trim()};
  try { await put("jobs", cur, d); } catch(e){ return; }
  $("reqNote").value = "";
  $("reqState").textContent = "Request saved. Sending to Drive…";
  await DRV.syncAll();
  $("reqState").textContent = navigator.onLine ? "Sent. Claude will draw it and tell you on your phone." : "Saved. It goes out with your next sync.";
};
function paintReq(){ const j = job(), r = j && j.layoutRequest; if ($("reqState") && r && !$("reqState").textContent) $("reqState").textContent = "Last asked " + new Date(r.at).toLocaleString([], {day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"}) + "."; }
setInterval(paintReq, 4000);""")
# --- downloads: iOS Safari save via link ---
rep('''  $("expText").hidden=false; $("expText").value=text; $("expText").select(); toast("Copy the text below and keep it somewhere safe.");''',
    '''  try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text],{type})); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 4000); toast("Saved to Files › Downloads"); return; } catch(e){}
  $("expText").hidden=false; $("expText").value=text; $("expText").select(); toast("Copy the text below and keep it somewhere safe.");''')

# --- Drive card in job details ---
rep('''    <div class="card">
      <h2>Back up this job</h2>''','''    <div class="card" id="drvCard">
      <h2>Sync to Google Drive</h2>
      <p class="note" style="margin:0">Copies every job to your Drive as <b>Jobs › Client › Job</b>: the job file, the photos and the marked-up photos. Only changes are sent. Needs Wi-Fi. Sync after every visit: the iPad alone is not a safe place to keep jobs.</p>
      <div class="actions"><button class="btn" id="drvSync">Sync all jobs now</button><span class="note" id="drvState" style="margin:0"></span></div>
      <details><summary class="note">Setup</summary>
        <label class="f">Sync link (from Apps Script)<input id="drvUrl" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec"></label>
        <label class="f">Sync key<input id="drvKey" autocomplete="off" spellcheck="false"></label>
        <div class="actions"><button class="btn small ghost" id="drvSave">Save and test</button></div>
      </details>
    </div>
    <div class="card">
      <h2>Back up this job</h2>''')
rep('''"Right now your data is kept only in this browser. Save a backup now and then."''','''"Your jobs are kept on this iPad. Sync to Google Drive keeps a copy in your Drive."''')

shim = r'''<script>
(function(){
"use strict";
window.__blobs = {};
function openDb(){ return new Promise(function(res, rej){ var r = indexedDB.open("jobtracker-ipad", 1); r.onupgradeneeded = function(){ r.result.createObjectStore("blobs"); }; r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; }); }
var dbp = openDb();
function tx(mode, fn){ return dbp.then(function(db){ return new Promise(function(res, rej){ var t = db.transaction("blobs", mode), st = t.objectStore("blobs"), out = fn(st); t.oncomplete = function(){ res(out && out.result !== undefined ? out.result : out); }; t.onerror = function(){ rej(t.error); }; }); }); }
window.__blobReady = dbp.then(function(db){ return new Promise(function(res){ var t = db.transaction("blobs","readonly"), st = t.objectStore("blobs"), c = st.openCursor(); c.onsuccess = function(){ var cur = c.result; if (cur){ window.__blobs[cur.key] = URL.createObjectURL(cur.value); cur.continue(); } else res(); }; c.onerror = function(){ res(); }; }); }).catch(function(){});
function rid(){ return "a" + Date.now().toString(36) + Math.random().toString(36).slice(2,8); }
window.__offAssets = {
  upload: function(blob){ var id = rid(); return tx("readwrite", function(st){ st.put(blob, id); }).then(function(){ window.__blobs[id] = URL.createObjectURL(blob); return {id: id, url: ""}; }, function(){ var e = new Error("The iPad storage is full."); throw e; }); },
  delete: function(id){ return tx("readwrite", function(st){ st.delete(id); }).then(function(){ delete window.__blobs[id]; }); },
  get: function(id){ return tx("readonly", function(st){ return st.get(id); }); }
};
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch(e){}
if ("serviceWorker" in navigator) window.addEventListener("load", function(){ navigator.serviceWorker.register("sw.js").catch(function(){}); });
document.documentElement.setAttribute("data-theme", "dark");
})();
</script>
'''
drv = open('/home/user/ipad/drive.js').read()
head = '''<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="Job Tracker">
<meta name="theme-color" content="#000000">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="manifest" href="manifest.webmanifest">
'''
# split src head part (title..style) from body: put everything up to first </style> in head
i = s.index('</style>') + len('</style>')
out = head + s[:i] + '\n</head>\n<body>\n' + shim + '<script>\n' + drv + '\n</script>\n' + s[i:] + '\n</body>\n</html>\n'
open('/home/user/ipad/index.html','w').write(out)
print("built", len(out))
