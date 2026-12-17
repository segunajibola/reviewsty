"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, Mic, RotateCcw, Square, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PublicDict } from "@/lib/i18n/public";

const MAX_SECONDS = 60;
const PREFERRED = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

const noop = () => () => {};

type State = "idle" | "recording" | "recorded" | "sending" | "done" | "error";

/**
 * Record (max 60 s) -> listen back -> re-record or turn into text.
 * The text goes into the form for the customer to check and edit; nothing is
 * submitted automatically and the recording is discarded afterwards.
 */
export function VoiceRecorder({ slug, t, onText }: { slug: string; t: PublicDict; onText: (text: string) => void }) {
  const [state, setState] = useState<State>("idle");
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const blob = useRef<Blob | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const supported = useSyncExternalStore(
    noop,
    () => "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia,
    () => false,
  );

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    recorder.current?.stream.getTracks().forEach((tr) => tr.stop());
  }, []);
  useEffect(() => () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
  }, [audioUrl]);

  if (!supported) return null;

  async function start() {
    setMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = PREFERRED.find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 });
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (timer.current) clearInterval(timer.current);
        const b = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
        blob.current = b;
        setAudioUrl(URL.createObjectURL(b));
        setState("recorded");
      };
      recorder.current = rec;
      rec.start(1000);
      setSeconds(0);
      setState("recording");
      timer.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_SECONDS) {
            setMessage(t.voiceLimit);
            if (rec.state === "recording") rec.stop();
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setMessage(t.voiceDenied);
      setState("error");
    }
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function transcribe() {
    if (!blob.current) return;
    setState("sending");
    setMessage(t.voiceWorking);
    try {
      const fd = new FormData();
      fd.append("audio", blob.current, "voice");
      const res = await fetch(`/api/public/r/${slug}/transcribe`, { method: "POST", body: fd });
      const body = (await res.json().catch(() => ({}))) as { text?: string };
      if (res.ok && body.text) {
        onText(body.text);
        setMessage(t.voiceDone);
        setState("done");
      } else {
        setMessage(t.voiceFailed);
        setState("recorded");
      }
    } catch {
      setMessage(t.offline);
      setState("recorded");
    }
  }

  return (
    <div className="grid gap-2 rounded-lg border border-dashed p-3">
      <p className="text-sm">{t.voiceTitle}</p>
      <div className="flex flex-wrap items-center gap-2">
        {state === "recording" ? (
          <Button type="button" variant="destructive" size="sm" onClick={stop}>
            <Square /> {t.voiceStop} ({MAX_SECONDS - seconds}s)
          </Button>
        ) : state === "idle" || state === "error" ? (
          <Button type="button" variant="outline" size="sm" onClick={start}>
            <Mic /> {t.voiceStart}
          </Button>
        ) : (
          <>
            {audioUrl && <audio controls src={audioUrl} className="h-9 max-w-full" />}
            <Button type="button" variant="outline" size="sm" onClick={start} disabled={state === "sending"}>
              <RotateCcw /> {t.voiceRedo}
            </Button>
            {state !== "done" && (
              <Button type="button" size="sm" onClick={transcribe} disabled={state === "sending"}>
                {state === "sending" ? <Loader2 className="animate-spin" /> : <Wand2 />} {t.voiceUse}
              </Button>
            )}
          </>
        )}
      </div>
      {message && (
        <p className="text-xs text-muted-foreground" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
