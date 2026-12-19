const cacheName = 'royal-public-v1';
const publicAssets = ['/style.css','/assets/royal-mark.svg','/assets/icon-192.png','/assets/icon-512.png','/assets/icon-maskable.png'];

self.addEventListener('install',event => {
 event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(publicAssets)));
});
self.addEventListener('activate',event => {
 event.waitUntil(caches.keys().then(names => Promise.all(names.filter(name => name.startsWith('royal-public-') && name !== cacheName).map(name => caches.delete(name)))));
});
self.addEventListener('fetch',event => {
 const {request} = event;
 const url = new URL(request.url);
 if (request.method !== 'GET' || url.origin !== self.location.origin) return;
 if (request.mode === 'navigate' && ['/', '/index.html', '/index'].includes(url.pathname)) {
  event.respondWith(fetch(request).catch(() => new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Royal Car Wash · Offline</title><style>body{background:#111;color:#f1d398;font:18px system-ui;margin:3rem auto;padding:1rem;max-width:35rem}</style><h1>You’re offline.</h1><p>Reconnect to book or track a wash. You can also call the studio on <a style="color:inherit" href="tel:+917999733813">79997 33813</a>.</p><p><a style="color:inherit" href="/">Retry connection</a></p></html>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})));
 } else if (!url.search && publicAssets.includes(url.pathname)) {
  event.respondWith(fetch(request).catch(() => caches.match(request)));
 }
});
