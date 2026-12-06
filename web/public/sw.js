/*
 * Vaato service worker.
 * Its only job is the Web Share Target: when someone shares an exported chat from
 * WhatsApp to the installed app (Android), the file is POSTed here. We keep it in a
 * local cache for the page to pick up, then open the app. Nothing leaves the device.
 *
 * The file name goes in a JSON entry, never in a header: WhatsApp names exports after
 * the chat ("WhatsApp Chat with Riya 🌸.txt"), and headers cannot hold emoji or
 * non-Latin text. If anything fails, the reason is stored so the page can explain it.
 */

const CACHE = 'vaato-share'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

const json = (data) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } })

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'POST' || url.pathname !== '/share-target') return

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      await Promise.all(['/shared-file', '/shared-meta', '/shared-error'].map((k) => cache.delete(k)))
      try {
        const form = await event.request.formData()
        // Android may send one file or several; take the first real file.
        const file = form.getAll('chat').find((f) => f && typeof f !== 'string')
        const text = form.get('text')
        if (file) {
          await cache.put('/shared-file', new Response(file))
          await cache.put('/shared-meta', json({ name: file.name || 'WhatsApp chat', type: file.type || '', size: file.size, at: Date.now() }))
        } else if (typeof text === 'string' && text.trim()) {
          await cache.put('/shared-file', new Response(text))
          await cache.put('/shared-meta', json({ name: 'Shared text', type: 'text/plain', size: text.length, at: Date.now() }))
        } else {
          await cache.put('/shared-error', json({ reason: 'empty' }))
          return Response.redirect('/?shared=error', 303)
        }
        return Response.redirect('/?shared=1', 303)
      } catch (e) {
        await cache.put('/shared-error', json({ reason: 'read', message: String(e && e.message ? e.message : e) })).catch(() => {})
        return Response.redirect('/?shared=error', 303)
      }
    })(),
  )
})
