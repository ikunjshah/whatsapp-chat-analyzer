/*
 * Vaato service worker.
 * Its only job is the Web Share Target: when someone shares an exported chat from
 * WhatsApp to the installed app (Android), the file is POSTed here. We keep it in a
 * local cache for the page to pick up, then open the app. Nothing leaves the device.
 */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'POST' || url.pathname !== '/share-target') return

  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData()
        const file = form.get('chat')
        const text = form.get('text')
        const cache = await caches.open('vaato-share')
        if (file && typeof file !== 'string') {
          await cache.put('/shared-file', new Response(file, { headers: { 'x-file-name': file.name || 'chat.zip' } }))
        } else if (typeof text === 'string' && text.trim()) {
          await cache.put('/shared-file', new Response(text, { headers: { 'x-file-name': 'shared.txt' } }))
        }
      } catch {
        // Fall through to the app; it shows the normal upload screen.
      }
      return Response.redirect('/?shared=1', 303)
    })(),
  )
})
