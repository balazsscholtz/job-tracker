// Offline cache for the iPad Job Tracker. Bump VERSION on every release.
var VERSION = "jt-ipad-4";
var CORE = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-512.png"];
self.addEventListener("install", function(e){ e.waitUntil(caches.open(VERSION).then(function(c){ return c.addAll(CORE); }).then(function(){ return self.skipWaiting(); })); });
self.addEventListener("activate", function(e){ e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.filter(function(k){ return k !== VERSION; }).map(function(k){ return caches.delete(k); })); }).then(function(){ return self.clients.claim(); })); });
self.addEventListener("fetch", function(e){
  var u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.hostname.indexOf("script.google") >= 0 || u.hostname.indexOf("googleusercontent") >= 0) return;
  if (u.origin === location.origin && (e.request.mode === "navigate" || u.pathname.endsWith("/") || u.pathname.endsWith(".html"))){
    // page: network first so updates arrive, cache when offline
    e.respondWith(fetch(e.request).then(function(r){ var c = r.clone(); caches.open(VERSION).then(function(ca){ ca.put("index.html", c); }); return r; }).catch(function(){ return caches.match("index.html"); }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function(hit){ return hit || fetch(e.request).then(function(r){ if (r.ok || r.type === "opaque"){ var c = r.clone(); caches.open(VERSION).then(function(ca){ ca.put(e.request, c); }); } return r; }); }));
});
