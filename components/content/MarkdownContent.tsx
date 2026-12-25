import type { ReactNode } from "react";

function safeLinkTarget(value: string): string | null {
  const target = value.trim();
  if (target.startsWith("/") && !target.startsWith("//")) return target;
  if (/^(https?:|mailto:|tel:)/i.test(target)) return target;
  return null;
}

function inlineContent(value: string): ReactNode[] {
  const parts = value.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const href = safeLinkTarget(link[2]);
      if (!href) return <span key={index}>{link[1]}</span>;
      const external = /^https?:/i.test(href);
      return <a key={index} href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined} className="font-bold text-tart-red-dark underline decoration-tart-red/30 underline-offset-4">{link[1]}</a>;
    }
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index} className="rounded bg-tart-charcoal/5 px-1.5 py-0.5">{part.slice(1, -1)}</code>;
    return <span key={index}>{part}</span>;
  });
}

export default function MarkdownContent({ content }: { content: string | null | undefined }) {
  const lines = (content ?? "").replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  let key = 0;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(<p key={key++}>{inlineContent(paragraph.join(" "))}</p>);
    paragraph = [];
  };
  const flushList = () => {
    if (!list.length) return;
    blocks.push(<ul key={key++} className="list-disc space-y-2 pr-6">{list.map((item, index) => <li key={index}>{inlineContent(item)}</li>)}</ul>);
    list = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const text = inlineContent(heading[2]);
      if (heading[1].length === 1) blocks.push(<h2 key={key++} className="pt-2 text-2xl font-extrabold">{text}</h2>);
      else if (heading[1].length === 2) blocks.push(<h3 key={key++} className="pt-2 text-xl font-extrabold">{text}</h3>);
      else blocks.push(<h4 key={key++} className="pt-2 text-lg font-bold">{text}</h4>);
      continue;
    }
    if (trimmed.startsWith("> ")) {
      flushParagraph();
      flushList();
      blocks.push(<blockquote key={key++} className="border-r-4 border-tart-red pr-4 text-lg font-bold leading-9 text-tart-brown">{inlineContent(trimmed.slice(2))}</blockquote>);
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      flushParagraph();
      list.push(trimmed.replace(/^[-*]\s+/, ""));
      continue;
    }
    flushList();
    paragraph.push(trimmed);
  }
  flushParagraph();
  flushList();

  return <div className="nf-prose space-y-5 text-[15px] leading-9 text-tart-ink-soft">{blocks}</div>;
}
