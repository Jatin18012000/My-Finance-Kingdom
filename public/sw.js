/**
 * MY FINANCE KINGDOM: shows the messages that api/alarm.js sends to this device, only in your own cloud. That is all it does.
 * It keeps no page and no number, so the app is always the newest one from the internet.
 */
"use strict";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch (x) { /* a letter without words */ }
  const words = (v, or) => (typeof v === "string" && v ? v.slice(0, 200) : or);
  e.waitUntil(self.registration.showNotification(words(d.title, "My Finance Kingdom"), { body: words(d.body, "Something happened with your login. Open the app and look."), icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: words(d.tag, "door") }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => (list.length ? list[0].focus() : self.clients.openWindow("/"))));
});
