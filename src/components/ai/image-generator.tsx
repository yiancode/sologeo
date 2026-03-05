"use client";

import { Download, ImageIcon, Loader2 } from "lucide-react";
import NextImage from "next/image";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const IMAGE_CREDITS = 20;

interface ImageGeneratorProps {
  initialBalance: number;
}

export function ImageGenerator({ initialBalance }: ImageGeneratorProps) {
  const [prompt, setPrompt] = useState("");
  const [size, setSize] = useState<"1024x1024" | "1792x1024" | "1024x1792">("1024x1024");
  const [loading, setLoading] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [balance, setBalance] = useState(initialBalance);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (balance < IMAGE_CREDITS) {
      toast.error(`Need ${IMAGE_CREDITS} credits to generate. You have ${balance}.`);
      return;
    }
    setLoading(true);
    setImageUrl(null);
    try {
      const res = await fetch("/api/ai/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, size }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Image generation failed");
        return;
      }
      setImageUrl(data.url);
      setBalance((b) => b - IMAGE_CREDITS);
      toast.success("Image generated!");
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!imageUrl) return;
    const a = document.createElement("a");
    a.href = imageUrl;
    a.download = `image-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h1 className="font-semibold">AI Image Generation</h1>
        <span className="text-sm text-muted-foreground">{balance} credits</span>
      </div>

      <div className="flex flex-col md:flex-row flex-1 gap-6 p-6 max-w-5xl mx-auto w-full">
        {/* Controls */}
        <div className="md:w-72 space-y-4 flex-shrink-0">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="prompt">Prompt</Label>
              <textarea
                id="prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="A futuristic city at sunset, cyberpunk style, ultra detailed..."
                required
                rows={6}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 resize-none"
              />
            </div>

            <div className="space-y-2">
              <Label>Size</Label>
              <Select value={size} onValueChange={(v) => setSize(v as typeof size)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1024x1024">Square (1024 × 1024)</SelectItem>
                  <SelectItem value="1792x1024">Landscape (1792 × 1024)</SelectItem>
                  <SelectItem value="1024x1792">Portrait (1024 × 1792)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button type="submit" className="w-full" disabled={loading || !prompt.trim()}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generating...
                </>
              ) : (
                `Generate (${IMAGE_CREDITS} credits)`
              )}
            </Button>
          </form>

          {imageUrl && (
            <Button variant="outline" className="w-full" onClick={handleDownload}>
              <Download className="h-4 w-4 mr-2" />
              Download
            </Button>
          )}

          <p className="text-xs text-muted-foreground">
            Powered by DALL-E 3 via OpenAI. Each image costs {IMAGE_CREDITS} credits.
          </p>
        </div>

        {/* Result */}
        <div className="flex-1 flex items-center justify-center rounded-lg border bg-muted/20 min-h-64">
          {loading ? (
            <div className="text-center text-muted-foreground space-y-3">
              <Loader2 className="h-8 w-8 animate-spin mx-auto" />
              <p className="text-sm">Generating your image...</p>
              <p className="text-xs">This may take 10–30 seconds</p>
            </div>
          ) : imageUrl ? (
            <div className="w-full h-full p-4 flex items-center justify-center">
              <NextImage
                src={imageUrl}
                alt={prompt}
                width={size === "1792x1024" ? 1792 : 1024}
                height={size === "1024x1792" ? 1792 : 1024}
                className="max-w-full max-h-full object-contain rounded"
                unoptimized
              />
            </div>
          ) : (
            <div className="text-center text-muted-foreground space-y-2 p-8">
              <ImageIcon className="h-12 w-12 mx-auto opacity-20" />
              <p className="text-sm">Your generated image will appear here</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
