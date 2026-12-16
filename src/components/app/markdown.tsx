/**
 * Minimal, safe Markdown renderer for our own in-app guides (headings,
 * bullet lists, paragraphs). Produces React elements only — no HTML injection.
 */
export function SimpleMarkdown({ source }: { source: string }) {
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={blocks.length} className="my-2 list-disc space-y-1 pl-5">
          {list.map((li, i) => <li key={i}>{li}</li>)}
        </ul>,
      );
      list = [];
    }
  };
  for (const raw of source.split("\n")) {
    const line = raw.trimEnd();
    if (/^-\s+/.test(line)) { list.push(line.replace(/^-\s+/, "")); continue; }
    flush();
    if (!line.trim()) continue;
    if (line.startsWith("## ")) blocks.push(<h3 key={blocks.length} className="mt-4 mb-1 text-sm font-semibold">{line.slice(3)}</h3>);
    else blocks.push(<p key={blocks.length} className="my-2">{line}</p>);
  }
  flush();
  return <div className="text-sm leading-relaxed">{blocks}</div>;
}
