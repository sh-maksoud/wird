// خدمة العمل دون إنترنت لتطبيق وِرد.
const VERSION = 'wird-v2'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})

const networkFirst = async (req) => {
  const cache = await caches.open(VERSION)
  try {
    const res = await fetch(req)
    if (res.ok) cache.put(req, res.clone())
    return res
  } catch {
    const hit = await cache.match(req)
    if (hit) return hit
    throw new Error('offline')
  }
}
const cacheFirst = async (req) => {
  const cache = await caches.open(VERSION)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone())
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  // الصفحة نفسها: الشبكة أولًا ثم النسخة المحفوظة.
  if (req.mode === 'navigate') {
    e.respondWith(networkFirst(req).catch(() => caches.match('/index.html')))
    return
  }
  // ملفات الموقع (بأسماء ثابتة المحتوى) والخطوط: من المحفوظ أولًا.
  if ((url.origin === location.origin && url.pathname.startsWith('/assets/')) || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(req)); return
  }
  // نص القرآن والتفسير وبيانات التلاوات والخطوط: الشبكة أولًا مع نسخة احتياطية.
  if (url.hostname === 'api.alquran.cloud' || url.hostname.endsWith('mp3quran.net') && url.pathname.startsWith('/v4') || url.hostname === 'fonts.googleapis.com' || url.origin === location.origin) {
    e.respondWith(networkFirst(req)); return
  }
  // ملفات الصوت تمر مباشرة إلى الشبكة.
})
