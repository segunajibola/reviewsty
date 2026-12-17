"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/lib/use-server-action";
import { removePushSubscription, savePushSubscription } from "@/app/actions/growth";

function keyToBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const noop = () => () => {};
const isSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/**
 * Opt-in only: the browser permission prompt appears when the owner presses
 * the button, never on page load.
 */
export function PushToggle({ vapidPublicKey }: { vapidPublicKey: string }) {
  const supported = useSyncExternalStore(noop, isSupported, () => false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const { run } = useServerAction();

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    navigator.serviceWorker
      .getRegistration("/")
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => !cancelled && setEndpoint(sub?.endpoint ?? null))
      .catch(() => {})
      .finally(() => !cancelled && setChecking(false));
    return () => {
      cancelled = true;
    };
  }, [supported]);

  if (!supported) {
    return (
      <p className="text-sm text-muted-foreground">
        This browser can&apos;t show alerts. On iPhone, add Reviewsty to your Home Screen first (Share → Add to Home Screen), then open it from there.
      </p>
    );
  }

  async function enable() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast.error("Alerts are blocked for this site. Allow notifications in your browser settings, then try again.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(vapidPublicKey) }));
      const res = await run(() => savePushSubscription(sub.toJSON(), navigator.userAgent));
      if (res.ok) setEndpoint(sub.endpoint);
      else await sub.unsubscribe();
    } catch {
      toast.error("Couldn't turn on alerts in this browser.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      const ep = sub?.endpoint ?? endpoint;
      await sub?.unsubscribe();
      if (ep) await run(() => removePushSubscription(ep));
      setEndpoint(null);
    } finally {
      setBusy(false);
    }
  }

  if (checking) return <Loader2 className="size-4 animate-spin text-muted-foreground" />;
  return endpoint ? (
    <Button type="button" variant="outline" onClick={disable} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <BellOff />} Turn off alerts on this device
    </Button>
  ) : (
    <Button type="button" onClick={enable} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <Bell />} Turn on alerts on this device
    </Button>
  );
}
