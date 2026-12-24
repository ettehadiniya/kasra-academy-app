self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  const clearOldCaches =
    typeof caches !== "undefined"
      ? caches
          .keys()
          .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
          .catch(() => undefined)
      : Promise.resolve();

  event.waitUntil(clearOldCaches.then(() => self.clients.claim()));
});

self.addEventListener("push", (event) => {
  let data = {
    title: "آکادمی بسکتبال کسری",
    body: "پیام جدیدی برای شما ثبت شده است.",
    url: "/dashboard",
    tag: "kasra-general",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        data = { ...data, ...parsed };
      }
    } catch {
      const text = event.data.text();
      if (text) data.body = text;
    }
  }

  const iconUrl =
    typeof data.icon === "string" && data.icon.trim()
      ? data.icon.trim()
      : "/icon-192.png";
  const badgeUrl =
    typeof data.badge === "string" && data.badge.trim()
      ? data.badge.trim()
      : "/icon-192.png";

  const options = {
    body: String(data.body || ""),
    dir: "rtl",
    lang: "fa",
    tag: String(data.tag || "kasra-general"),
    renotify: true,
    icon: iconUrl,
    badge: badgeUrl,
    data: {
      url:
        typeof data.url === "string" &&
        data.url.startsWith("/") &&
        !data.url.startsWith("//")
          ? data.url
          : "/dashboard",
    },
  };

  event.waitUntil(
    self.registration.showNotification(
      String(data.title || "آکادمی بسکتبال کسری"),
      options
    )
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawUrl = event.notification.data && event.notification.data.url;
  const targetPath =
    typeof rawUrl === "string" &&
    rawUrl.startsWith("/") &&
    !rawUrl.startsWith("//")
      ? rawUrl
      : "/dashboard";
  const targetAbsolute = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url === targetAbsolute && "focus" in client) {
            return client.focus();
          }
        }
        for (const client of windowClients) {
          if (
            client.url.startsWith(self.location.origin) &&
            "focus" in client
          ) {
            if ("navigate" in client) {
              return client
                .navigate(targetAbsolute)
                .then((navigated) =>
                  navigated && "focus" in navigated
                    ? navigated.focus()
                    : client.focus()
                );
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetAbsolute);
        }
        return undefined;
      })
  );
});
