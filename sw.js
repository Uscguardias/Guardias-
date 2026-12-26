// Guarda la app (no los datos) para que abra sin conexión. Al publicar una versión nueva, cambia el número.
const V='g-8',F=['./','index.html','app.css','app.js','config.js','motor.js','manifest.webmanifest','icons/192.png','icons/180.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('g-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(V).then(k=>k.put(e.request,c)))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html'):Response.error()))))});
// Notificaciones: se enseñan aunque la app esté cerrada; al tocarlas se abre en su sitio
self.addEventListener('push',e=>{let m={};try{m=e.data.json()}catch(_){}e.waitUntil(self.registration.showNotification(m.t||'Guardias',{body:m.c||'Tienes un aviso nuevo.',icon:'icons/192.png',lang:'es',data:{ir:m.ir||'hoy'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const ir=(e.notification.data||{}).ir||'hoy';e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const c=l.find(x=>x.url.startsWith(self.registration.scope));if(c){c.postMessage({ir});return c.focus()}return self.clients.openWindow('./?ir='+ir)}))});
