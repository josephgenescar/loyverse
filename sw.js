// Konektem Service Worker v1778104007
var CACHE_NAME = 'konektem-v1778104007';
var STATIC_FILES = ['/', '/index.html', '/app.html', '/app.js', '/manifest.json', '/app.js',
  '/status.html'];

self.addEventListener('install', function(e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(function(c){ return c.addAll(STATIC_FILES).catch(function(){}); }));
});

self.addEventListener('activate', function(e) {
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ if(k!==CACHE_NAME) return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('message', function(event) {
  if(!event.data || event.data.type !== 'STOCK_ALERT') return;
  var epuise = event.data.epuise || [];
  var bas = event.data.bas || [];
  var body = '';
  if(epuise.length) body += '🔴 ÉPUISÉ: ' + epuise.slice(0,3).join(', ');
  if(bas.length) body += (body?'\n':'') + '🟡 Stock bas: ' + bas.slice(0,3).join(', ');
  if(!body) return;
  self.registration.showNotification('⚠️ Konektem — Alèt Stock', {
    body: body, tag: 'stock-alert', requireInteraction: true,
    actions: [{action:'open', title:'📦 Voir stocks'}, {action:'wa', title:'📲 WhatsApp'}]
  });
});

self.addEventListener('push', function(event) {
  var payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch(error) {}
  event.waitUntil(self.registration.showNotification(payload.title || 'Konektem', {
    body: payload.body || 'Nouvo aktivite nan biznis ou.',
    icon: '/manifest-icon.png',
    badge: '/manifest-icon.png',
    tag: payload.tag || 'konektem-push',
    data: {url: payload.url || '/app.html'},
    renotify: true
  }));
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  if(event.action === 'wa') { event.waitUntil(clients.openWindow('https://wa.me/50948868964')); return; }
  var targetUrl = new URL(event.notification.data && event.notification.data.url || '/app.html', self.location.origin).href;
  event.waitUntil(clients.matchAll({type:'window', includeUncontrolled:true}).then(function(list){
    for(var i=0;i<list.length;i++){ if(list[i].url.startsWith(self.location.origin)){ list[i].navigate(targetUrl); return list[i].focus(); } }
    return clients.openWindow(targetUrl);
  }));
});

self.addEventListener('fetch', function(event) {
  if(event.request.method !== 'GET') return;
  var requestUrl = new URL(event.request.url);
  if(requestUrl.origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).then(function(r){
    if(r && r.status===200){ var c=r.clone(); caches.open(CACHE_NAME).then(function(cache){cache.put(event.request,c);}); }
    return r;
  }).catch(function(){
    return caches.match(event.request).then(function(cached){
      return cached || Response.error();
    });
  }));
});
