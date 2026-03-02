"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface QRCodeData {
  sceneId: string;
  qrcodeUrl: string;
  expiresAt: string;
}

type Status = "loading" | "ready" | "scanned" | "confirmed" | "expired" | "error";

export function WechatQRCode() {
  const router = useRouter();
  const [qrData, setQrData] = useState<QRCodeData | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const eventSourceRef = useRef<EventSource | null>(null);

  const fetchQRCode = async () => {
    setStatus("loading");
    try {
      const res = await fetch("/api/wechat/qrcode");
      if (!res.ok) throw new Error("Failed to fetch QR code");
      const data: QRCodeData = await res.json();
      setQrData(data);
      setStatus("ready");
      startSSE(data.sceneId);
    } catch {
      setStatus("error");
      toast.error("Failed to load QR code");
    }
  };

  const startSSE = (sceneId: string) => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const es = new EventSource(`/api/wechat/sse?sceneId=${sceneId}`);
    eventSourceRef.current = es;

    es.onmessage = async (event) => {
      const data = JSON.parse(event.data);

      switch (data.status) {
        case "scanned":
          setStatus("scanned");
          break;
        case "confirmed":
          setStatus("confirmed");
          // The session cookie should already be set by the callback
          // Just redirect to dashboard
          toast.success("WeChat login successful!");
          setTimeout(() => router.push("/dashboard"), 500);
          es.close();
          break;
        case "expired":
        case "timeout":
          setStatus("expired");
          es.close();
          break;
        case "error":
          setStatus("error");
          toast.error(data.message || "Login failed");
          es.close();
          break;
      }
    };

    es.onerror = () => {
      setStatus("error");
      es.close();
    };
  };

  useEffect(() => {
    fetchQRCode();
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-48 w-48 rounded-lg border bg-muted flex items-center justify-center overflow-hidden">
        {status === "loading" && (
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        )}

        {(status === "ready" || status === "scanned") && qrData && (
          <QRCodeImage url={qrData.qrcodeUrl} />
        )}

        {status === "scanned" && (
          <div className="absolute inset-0 bg-background/80 flex items-center justify-center">
            <p className="text-sm font-medium text-green-600">Confirm in WeChat</p>
          </div>
        )}

        {status === "confirmed" && (
          <div className="absolute inset-0 bg-background/80 flex items-center justify-center">
            <p className="text-sm font-medium text-green-600">✓ Login successful</p>
          </div>
        )}

        {(status === "expired" || status === "error") && (
          <div className="absolute inset-0 bg-background/80 flex flex-col items-center justify-center gap-2">
            <p className="text-sm text-muted-foreground">QR code expired</p>
          </div>
        )}
      </div>

      {status === "ready" && (
        <p className="text-xs text-muted-foreground text-center">
          Open WeChat and scan the QR code to login
        </p>
      )}

      {(status === "expired" || status === "error") && (
        <Button variant="outline" size="sm" onClick={fetchQRCode}>
          Refresh QR Code
        </Button>
      )}
    </div>
  );
}

/**
 * Renders a QR code for the given URL using a canvas.
 * Uses the browser's built-in BarcodeDetector API or falls back to an img.
 */
function QRCodeImage({ url }: { url: string }) {
  // For simplicity, use an external QR code service
  // In production, use a proper QR code library like qrcode
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(url)}`;

  return (
    // biome-ignore lint/a11y/useAltText: QR code for WeChat login
    <img
      src={qrImageUrl}
      width={180}
      height={180}
      className="rounded"
    />
  );
}
