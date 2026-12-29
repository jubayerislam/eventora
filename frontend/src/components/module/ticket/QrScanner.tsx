"use client";

import * as React from "react";
import { Camera, CameraOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/* The native BarcodeDetector API (Chrome / Edge on Android, ChromeOS, macOS; Safari 17+ behind a flag).
   No extra dependency: where it is missing the page falls back to typing the code. */
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

const getDetectorCtor = (): BarcodeDetectorCtor | null => {
  if (typeof window === "undefined") return null;
  return (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector ?? null;
};

type Support = "checking" | "supported" | "unsupported";

const subscribeNoop = () => () => {};

/** Camera QR scanner. Calls `onDetect` with each new code (the same code is ignored for a few seconds). */
export function QrScanner({ onDetect, paused }: { onDetect: (value: string) => void; paused?: boolean }) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const lastRef = React.useRef<{ value: string; at: number }>({ value: "", at: 0 });
  const onDetectRef = React.useRef(onDetect);
  const pausedRef = React.useRef(Boolean(paused));
  const [active, setActive] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [formatSupport, setFormatSupport] = React.useState<Support>("checking");

  React.useEffect(() => {
    onDetectRef.current = onDetect;
    pausedRef.current = Boolean(paused);
  });

  const hasApi = React.useSyncExternalStore(
    subscribeNoop,
    () => Boolean(getDetectorCtor()) && Boolean(navigator.mediaDevices?.getUserMedia),
    () => false,
  );

  React.useEffect(() => {
    const Ctor = getDetectorCtor();
    if (!hasApi || !Ctor) return;
    let cancelled = false;
    const check = Ctor.getSupportedFormats ? Ctor.getSupportedFormats() : Promise.resolve(["qr_code"]);
    check
      .then((formats) => !cancelled && setFormatSupport(formats.includes("qr_code") ? "supported" : "unsupported"))
      .catch(() => !cancelled && setFormatSupport("unsupported"));
    return () => {
      cancelled = true;
    };
  }, [hasApi]);

  const support: Support = !hasApi ? "unsupported" : formatSupport;

  const stop = React.useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  }, []);

  React.useEffect(() => stop, [stop]);

  // detection loop while the camera runs
  React.useEffect(() => {
    const Ctor = getDetectorCtor();
    if (!active || !Ctor) return;
    const detector = new Ctor({ formats: ["qr_code"] });
    let busy = false;
    const id = window.setInterval(async () => {
      const video = videoRef.current;
      if (busy || pausedRef.current || !video || video.readyState < 2) return;
      busy = true;
      try {
        const codes = await detector.detect(video);
        const value = codes[0]?.rawValue?.trim();
        const now = Date.now();
        if (value && (value !== lastRef.current.value || now - lastRef.current.at > 4000)) {
          lastRef.current = { value, at: now };
          if (navigator.vibrate) navigator.vibrate(60);
          onDetectRef.current(value);
        }
      } catch {
        // a frame that cannot be read — try the next one
      } finally {
        busy = false;
      }
    }, 300);
    return () => window.clearInterval(id);
  }, [active]);

  const start = async () => {
    setError(null);
    setStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      setError(
        name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access in the browser, or type the code below."
          : name === "NotFoundError"
            ? "No camera found on this device. Type the code below."
            : "Could not start the camera. Type the code below.",
      );
      stop();
    } finally {
      setStarting(false);
    }
  };

  if (support === "unsupported") {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
        <CameraOff size={18} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
        <p>
          This browser can&apos;t scan QR codes with the camera. Use Chrome on Android, or type the code printed under the guest&apos;s QR
          code below.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-900">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline aria-label="Camera preview" />
        {active ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <div className="h-1/2 w-1/2 max-w-[260px] rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]" />
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-300">
            <Camera size={28} aria-hidden="true" />
            <p className="text-sm">Point the camera at the guest&apos;s QR code.</p>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      )}
      {active ? (
        <Button variant="outline" className="h-10 w-full gap-2 rounded-xl" onClick={stop}>
          <CameraOff size={16} aria-hidden="true" /> Stop camera
        </Button>
      ) : (
        <Button className="h-10 w-full gap-2 rounded-xl" onClick={start} disabled={starting || support === "checking"}>
          {starting ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}
          {starting ? "Starting camera…" : "Start camera"}
        </Button>
      )}
    </div>
  );
}
