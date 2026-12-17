"use client";

import { useState } from "react";
import { Label } from "@/components/ui/label";
import { selectClass } from "@/components/form";
import { CopyButton } from "@/components/app/copy-button";

/** Lets the owner pick options, preview the widget live and copy the embed code. */
export function WidgetBuilder({ src }: { src: string }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [max, setMax] = useState(3);
  const q = new URLSearchParams({ max: String(max), ...(theme === "dark" ? { theme } : {}), ...(layout === "grid" ? { layout } : {}) });
  const url = `${src}?${q}`;
  const height = layout === "grid" ? 420 : Math.min(160 * max + 80, 900);
  const code = `<iframe src="${url}" title="Customer reviews" loading="lazy" style="width:100%;max-width:720px;height:${height}px;border:0" ></iframe>`;

  return (
    <section className="rounded-xl border bg-card">
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-medium">Set up and copy</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Paste the code into your website builder&apos;s &ldquo;HTML&rdquo; or &ldquo;Embed&rdquo; block.</p>
      </div>
      <div className="grid gap-4 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="w-theme">Colours</Label>
            <select id="w-theme" className={selectClass} value={theme} onChange={(e) => setTheme(e.target.value as "light" | "dark")}>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="w-layout">Layout</Label>
            <select id="w-layout" className={selectClass} value={layout} onChange={(e) => setLayout(e.target.value as "list" | "grid")}>
              <option value="list">List</option>
              <option value="grid">Grid</option>
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="w-max">Reviews shown</Label>
            <select id="w-max" className={selectClass} value={max} onChange={(e) => setMax(Number(e.target.value))}>
              {[1, 2, 3, 4, 6, 9, 12].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label>Embed code</Label>
          <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap break-all">{code}</pre>
          <div><CopyButton text={code} label="Copy code" /></div>
        </div>
        <div className="grid gap-1.5">
          <Label>Preview</Label>
          <iframe key={url} src={url} title="Widget preview" className="w-full rounded-lg border" style={{ height }} />
        </div>
      </div>
    </section>
  );
}
