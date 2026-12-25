// Google Drive sync for the iPad Job Tracker, through Bobby's own Apps Script web app.
// No Google sign-in on the iPad: the script runs as Bobby and writes into Drive › Jobs › Client › Job.
var DRV = (function(){
  "use strict";
  var H = null, busy = false;
  var KEY_URL = "jobtracker.ipad.syncurl", KEY_SECRET = "jobtracker.ipad.synckey", KEY_SENT = "jobtracker.ipad.sent", KEY_LAST = "jobtracker.ipad.lastsync";
  var DEFAULT_URL = "", DEFAULT_SECRET = "";
  function $(id){ return document.getElementById(id); }
  function ls(k, d){ try { var v = localStorage.getItem(k); return v === null ? d : v; } catch(e){ return d; } }
  function lsSet(k, v){ try { localStorage.setItem(k, v); } catch(e){} }
  function url(){ return ls(KEY_URL, DEFAULT_URL); }
  function secret(){ return ls(KEY_SECRET, DEFAULT_SECRET); }
  function sent(){ try { return JSON.parse(ls(KEY_SENT, "{}")) || {}; } catch(e){ return {}; } }
  function state(t){ var el = $("drvState"); if (el) el.textContent = t || ""; }
  function clean(n){ return String(n || "").replace(/[\\\/:*?"<>|#]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Untitled"; }

  function post(body){
    body.key = secret();
    return fetch(url(), {method: "POST", headers: {"Content-Type": "text/plain;charset=utf-8"}, body: JSON.stringify(body), redirect: "follow"})
      .then(function(r){ return r.text(); })
      .then(function(t){ var j; try { j = JSON.parse(t); } catch(e){ throw new Error("The sync link didn't answer properly. Check the link in Setup."); } if (!j.ok) throw new Error(j.error || "Drive refused the file."); return j; });
  }
  function b64(blob){
    return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(String(r.result).split(",")[1] || ""); }; r.onerror = function(){ rej(r.error); }; r.readAsDataURL(blob); });
  }
  function jobSig(jid){ var snap = H.snapshotFor(jid); snap.photos = snap.photos.map(function(p){ var o = Object.assign({}, p); delete o.dataUrl; delete o.url; return o; }); var sig = JSON.stringify(Object.assign({}, snap, {exportedAt: ""})); return sig.length + ":" + hash(sig); }
  function photoVer(p){ return String(p.v || 0) + ":" + JSON.stringify(p.marks || []).length + ":" + (p.title || ""); }
  function pending(){
    if (!H) return 0; if (!url()) return Object.keys(H.jobs()).length; var done = sent(), jobs = H.jobs(), n = 0;
    Object.keys(jobs).forEach(function(id){ var dirty = done["job:" + id] !== jobSig(id); if (!dirty) H.photosFor(id).forEach(function(p){ if (done["ph:" + p.id] !== photoVer(p)) dirty = true; }); if (dirty) n++; });
    return n;
  }
  function paintTop(){
    var b = $("drvTop"); if (!b) return;
    var n = pending(), cls = busy ? "busy" : n ? "todo" : "ok";
    b.className = "drvtop " + cls;
    b.textContent = busy ? "Syncing…" : n ? "● On iPad only · Sync" : "✓ In Drive";
  }
  var autoT = null;
  function autoSoon(ms){ clearTimeout(autoT); paintTop(); if (!url()) return; autoT = setTimeout(function(){ if (navigator.onLine && pending()) syncAll(true); }, ms || 15000); }
  function syncJob(jid, j, done){
    var where = {jobId: jid, client: clean(j.client), title: clean(j.title || "Job")};
    var snap = H.snapshotFor(jid);
    snap.photos = snap.photos.map(function(p){ var o = Object.assign({}, p); delete o.dataUrl; delete o.url; return o; });
    var text = JSON.stringify(snap, null, 1), n = 0, sig = JSON.stringify(Object.assign({}, snap, {exportedAt: ""}));
    var jkey = "job:" + jid;
    var first = done[jkey] === sig.length + ":" + hash(sig) ? Promise.resolve() :
      post(Object.assign({action: "file", name: "job.json", mime: "application/json", text: text}, where)).then(function(){ done[jkey] = sig.length + ":" + hash(sig); lsSet(KEY_SENT, JSON.stringify(done)); });
    return first.then(function(){
      var chain = Promise.resolve();
      H.photosFor(jid).forEach(function(p){
        chain = chain.then(function(){
          var k = "ph:" + p.id, ver = photoVer(p);
          if (done[k] === ver) return;
          var base = clean(p.title || "Photo") + " - " + p.id.slice(-5);
          return window.__offAssets.get(p.assetId).then(function(orig){
            var a = orig && !done[k + ":o"] ? b64(orig).then(function(d){ return post(Object.assign({action: "file", folder: "Photos", name: base + ".jpg", mime: "image/jpeg", b64: d}, where)); }).then(function(){ done[k + ":o"] = 1; }) : Promise.resolve();
            return a.then(function(){
              if (!(p.marks || []).length) return;
              return H.renderMarked(p, 1600).then(function(cv){ return H.toBlob(cv, 0.8); }).then(b64).then(function(d){
                return post(Object.assign({action: "file", folder: "Photos", name: base + " (marked).jpg", mime: "image/jpeg", b64: d}, where));
              });
            });
          }).then(function(){ done[k] = ver; n++; lsSet(KEY_SENT, JSON.stringify(done)); state("Sent " + n + " photo" + (n > 1 ? "s" : "") + " for " + where.client + "…"); });
        });
      });
      return chain.then(function(){ return n; });
    });
  }
  function hash(s){ var h = 0; for (var i = 0; i < s.length; i++){ h = (h * 31 + s.charCodeAt(i)) | 0; } return h; }
  function syncAll(quiet){
    if (busy) return Promise.resolve(false);
    if (!url()){ state("Sync isn't set up yet. Open Setup below."); if (!quiet) H.toast("Drive sync isn't set up yet (Job details › Sync)."); return Promise.resolve(false); }
    if (!navigator.onLine){ state("No internet right now. Your jobs are safe on the iPad. Sync when you're on Wi-Fi."); return Promise.resolve(false); }
    busy = true; var btn = $("drvSync"); if (btn) btn.disabled = true; paintTop();
    var jobs = H.jobs(), ids = Object.keys(jobs), done = sent(), total = 0, chain = Promise.resolve();
    state("Syncing…");
    ids.forEach(function(id){ chain = chain.then(function(){ state("Syncing " + clean(jobs[id].client) + "…"); return syncJob(id, jobs[id], done).then(function(n){ total += n; }); }); });
    return chain.then(function(){
      lsSet(KEY_LAST, new Date().toISOString());
      state((ids.length === 1 ? "Your job is" : "All " + ids.length + " jobs are") + " in Drive" + (total ? " (" + total + " photo" + (total > 1 ? "s" : "") + " sent)" : "") + ". " + new Date().toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"}));
      if (!quiet) H.toast("Synced to Google Drive"); paintBadge();
    }).catch(function(e){
      state("Sync stopped: " + (e && e.message || "no connection") + " Nothing is lost. Try again.");
    }).then(function(){ busy = false; if (btn) btn.disabled = false; paintTop(); if (pending()) autoSoon(60000); });
  }
  function test(){
    if (!url()){ H.toast("Paste the sync link first."); return; }
    state("Testing…");
    post({action: "ping"}).then(function(j){ state("Connected to Drive" + (j.root ? " (" + j.root + ")" : "") + "."); }).catch(function(e){ state("Test failed: " + (e && e.message || "no connection")); });
  }
  function paintBadge(){
    var b = $("drvBadge"); if (!b) return;
    var l = ls(KEY_LAST, ""), days = l ? (Date.now() - new Date(l).getTime()) / 864e5 : 99;
    b.hidden = true; b.textContent = l ? "Not synced for " + Math.floor(days) + " days" : "Not synced to Drive yet";
  }
  function setup(h){
    H = h;
    // One-tap setup: #sync=<base64 of "link|key"> (kept on this device only, never in the repository)
    try { var m = /[#&]sync=([^&]+)/.exec(location.hash); if (m){ var v = atob(decodeURIComponent(m[1])).split("|"); if (/^https:\/\/script\.google\.com\//.test(v[0]) && v[1]){ lsSet(KEY_URL, v[0]); lsSet(KEY_SECRET, v[1]); } history.replaceState(null, "", location.pathname); } } catch(e){}
    if ($("drvUrl")) $("drvUrl").value = url();
    if ($("drvKey")) $("drvKey").value = secret();
    if ($("drvSave")) $("drvSave").onclick = function(){ lsSet(KEY_URL, $("drvUrl").value.trim()); lsSet(KEY_SECRET, $("drvKey").value.trim()); H.toast("Saved"); test(); };
    if ($("drvSync")) $("drvSync").onclick = syncAll;
    var l = ls(KEY_LAST, ""); if (l) state("Last sync " + new Date(l).toLocaleString([], {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) + ".");
    paintBadge(); paintTop();
    if ($("drvTop")) $("drvTop").onclick = function(){ if (!url()){ H.toast("Set up Drive sync first: Job details › Sync to Google Drive › Setup."); return; } if (!navigator.onLine){ H.toast("No internet. It will sync by itself when the iPad is online."); return; } syncAll(); };
    window.addEventListener("online", function(){ autoSoon(3000); });
    document.addEventListener("visibilitychange", function(){ if (!document.hidden) autoSoon(3000); });
    window.__onLocalSave = function(){ autoSoon(15000); };
    autoSoon(4000);
  }
  return {setup: setup, syncAll: syncAll, paint: paintTop};
})();
