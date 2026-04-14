import { useEffect, useMemo, useRef } from "react";
import { http } from "../api/http";
import { getStoredUser, isAuthed } from "../app/auth";

const POLL_MS = 25000;

function getDeviceKey(userId) {
  const key = `lhs-browser-device-${userId}`;
  const existing = window.localStorage.getItem(key);
  if (existing) return existing;
  const created = `browser-${userId}-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  window.localStorage.setItem(key, created);
  return created;
}

function getNotificationStorageKey(userId) {
  return `lhs-notification-last-seen-${userId}`;
}

async function ensureServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.register("/notify-sw.js");
    return registration;
  } catch (error) {
    console.warn("Không thể đăng ký service worker thông báo:", error);
    return null;
  }
}

async function showBrowserNotification(registration, item) {
  const title = item.title || "Thông báo mới";
  const options = {
    body: item.message || "Bạn có một cập nhật mới trên hệ thống.",
    tag: `lhs-${item.id}`,
    data: {
      url: item.action_url || "/customer/notifications",
      notificationId: item.id,
    },
    icon: "/favicon.svg",
    badge: "/favicon.svg",
  };

  if (registration?.showNotification) {
    await registration.showNotification(title, options);
    return;
  }

  if (typeof Notification !== "undefined") {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      if (item.action_url) {
        window.location.href = item.action_url;
      }
    };
  }
}

export default function NotificationBridge() {
  const user = useMemo(() => getStoredUser(), []);
  const registrationRef = useRef(null);
  const lastSeenIdRef = useRef(0);
  const browserEnabledRef = useRef(true);
  const deviceKeyRef = useRef(user?.id ? getDeviceKey(user.id) : null);

  useEffect(() => {
    let stopped = false;
    let timer = null;

    if (!isAuthed() || !user?.id) return undefined;

    async function syncDevice(permissionState) {
      try {
        await http.post("/notifications/devices", {
          device_key: deviceKeyRef.current,
          browser_label: navigator.userAgent,
          permission_state: permissionState,
          is_active: permissionState === "granted",
        });
      } catch (error) {
        console.warn("Không thể đồng bộ thiết bị thông báo:", error?.response?.data?.message || error.message);
      }
    }

    async function bootstrapBridge() {
      registrationRef.current = await ensureServiceWorker();
      const permissionState = typeof Notification === "undefined" ? "unsupported" : Notification.permission;
      await syncDevice(permissionState);

      try {
        const prefResponse = await http.get("/notification-preferences");
        browserEnabledRef.current = Number(prefResponse.data?.settings?.browser_enabled ?? 1) === 1;
      } catch (error) {
        browserEnabledRef.current = true;
      }

      try {
        const initialResponse = await http.get("/notifications", { params: { limit: 20 } });
        const firstId = Number(initialResponse.data?.items?.[0]?.id || 0);
        const storageKey = getNotificationStorageKey(user.id);
        const stored = Number(window.localStorage.getItem(storageKey) || 0);
        const initialSeen = stored || firstId;
        lastSeenIdRef.current = initialSeen;
        if (firstId > initialSeen) {
          window.localStorage.setItem(storageKey, String(firstId));
          lastSeenIdRef.current = firstId;
        }
      } catch {
        lastSeenIdRef.current = Number(window.localStorage.getItem(getNotificationStorageKey(user.id)) || 0);
      }

      timer = window.setInterval(async () => {
        if (stopped) return;
        try {
          const response = await http.get("/notifications", {
            params: {
              since_id: lastSeenIdRef.current,
              limit: 15,
            },
          });
          const items = Array.isArray(response.data?.items) ? [...response.data.items].reverse() : [];
          if (!items.length) return;

          const newestId = Math.max(...items.map((item) => Number(item.id || 0)));
          if (newestId > lastSeenIdRef.current) {
            lastSeenIdRef.current = newestId;
            window.localStorage.setItem(getNotificationStorageKey(user.id), String(newestId));
          }

          if (!browserEnabledRef.current || typeof Notification === "undefined" || Notification.permission !== "granted") {
            return;
          }

          for (const item of items) {
            if (Number(item.is_read) === 1) continue;
            await showBrowserNotification(registrationRef.current, item);
            await http.post(`/notifications/${item.id}/browser-delivered`, {
              device_key: deviceKeyRef.current,
              browser_label: navigator.userAgent,
              permission_state: Notification.permission,
            });
          }
        } catch (error) {
          console.warn("Không thể đồng bộ thông báo nền:", error?.response?.data?.message || error.message);
        }
      }, POLL_MS);
    }

    bootstrapBridge();

    const handleVisibility = async () => {
      const permissionState = typeof Notification === "undefined" ? "unsupported" : Notification.permission;
      await syncDevice(permissionState);
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      stopped = true;
      if (timer) window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [user?.id]);

  return null;
}
