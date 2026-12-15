import { useEffect, useMemo, useState, type ElementType, type ReactNode } from 'react';
import { Printer } from 'lucide-react';

export type ArticleSection = {
  id: string;
  title: string;
  level: number;
  markdown: string;
};

export function getArticleSections(markdown: string): ArticleSection[] {
  const blocks = (markdown || '')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  const headings = blocks.flatMap((block, index) => {
    const match = /^(#{1,5})\s+(.+)$/.exec(block);
    return match
      ? [{ index, level: match[1].length, title: match[2] }]
      : [];
  });
  return headings.map((heading) => {
    const nextHeading = headings.find(
      (item) => item.index > heading.index && item.level <= heading.level,
    );
    return {
      id: `block-${heading.index}`,
      title: heading.title,
      level: heading.level,
      markdown: blocks
        .slice(heading.index, nextHeading?.index)
        .join('\n\n'),
    };
  });
}

export function ArticlePrintControls({
  markdown,
  articleTitle,
}: {
  markdown: string;
  articleTitle: string;
}) {
  const sections = useMemo(() => getArticleSections(markdown), [markdown]);
  const [selectedId, setSelectedId] = useState('');
  const [printing, setPrinting] = useState<ArticleSection | null>(null);
  const selectedSection = sections.find((section) => section.id === selectedId);

  useEffect(() => {
    if (!printing) return;
    let active = true;
    const cleanup = () => {
      if (!active) return;
      active = false;
      document.body.classList.remove('print-section-mode');
      setPrinting(null);
    };
    document.body.classList.add('print-section-mode');
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
    cleanup();
    return () => {
      window.removeEventListener('afterprint', cleanup);
      document.body.classList.remove('print-section-mode');
    };
  }, [printing]);

  return (
    <>
      <div className="no-print inline-flex items-center gap-2">
        <select
          value={selectedId}
          onChange={(event) => setSelectedId(event.target.value)}
          disabled={!sections.length}
          aria-label="Article section to print"
          className="h-9 max-w-48 rounded-xl border border-white/10 bg-[#171821] px-2 text-xs text-[#c2c0c0] disabled:opacity-45"
          data-testid="select-print-article-section"
        >
          <option value="">
            {sections.length ? 'Choose section…' : 'No sections'}
          </option>
          {sections.map((section) => (
            <option key={section.id} value={section.id}>
              {`${'#'.repeat(section.level)} ${section.title}`}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!selectedSection}
          onClick={() => setPrinting(selectedSection || null)}
          className="pressable inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-[#a2a2ae] hover:border-[#f9be4b]/40 hover:text-[#f7f0e4] disabled:cursor-not-allowed disabled:opacity-40"
          data-testid="button-print-article-section"
        >
          <Printer size={14} /> Print Section
        </button>
      </div>
      {printing ? (
        <div className="print-section-document">
          <p className="mb-6 border-b border-gray-300 pb-3 font-mono text-sm">
            game night :D / {articleTitle}
          </p>
          <ArticleMarkdown markdown={printing.markdown} compact />
        </div>
      ) : null}
    </>
  );
}

function safeImageSource(source: string) {
  const trimmed = source.trim();
  if (/^data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-z0-9+/]+=*$/i.test(trimmed)) return trimmed;
  return '';
}

export function ArticleMarkdown({ markdown, compact = false }: { markdown?: string; compact?: boolean }) {
  const blocks = useMemo(() => (markdown || '').split(/\n{2,}/).map((block) => block.trim()).filter(Boolean), [markdown]);
  if (!blocks.length) return null;
  return <section className={compact ? '' : 'mt-12 border-t border-white/[0.09] pt-10'} data-testid="section-article-markdown">
    {!compact && <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#777984]">From the field desk</p>}
    <div className={`article-copy ${compact ? 'mt-2' : 'mt-5'} space-y-4`} data-testid="content-article-markdown">
      {blocks.map((block, index) => {
        const heading = /^(#{1,6})\s+(.+)$/.exec(block);
        const image = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(block);
        if (heading) {
          const level = heading[1].length;
          const text = heading[2];
          const Tag = `h${level}` as ElementType;
          const headingSize = ['text-3xl', 'text-2xl', 'text-xl', 'text-lg', 'text-base', 'text-sm'][level - 1];
          return <Tag key={index} className={`pt-2 font-semibold tracking-[-0.04em] ${headingSize}`} data-testid={`article-heading-${index}`}>{inlineMarkup(text, `heading-${index}`)}</Tag>;
        }
        if (image) {
          const src = safeImageSource(image[2]);
          return src ? <figure key={index} className="overflow-hidden rounded-2xl border border-white/10 bg-[#171821]" data-testid={`article-image-${index}`}><img src={src} alt={image[1]} loading="lazy" className="max-h-[480px] w-full object-contain" /><figcaption className="px-4 py-3 text-xs text-[#898997]">{image[1]}</figcaption></figure> : null;
        }
        const ordered = block.split('\n').every((line) => /^\s*\d+\.\s+/.test(line));
        const unordered = block.split('\n').every((line) => /^\s*[-*]\s+/.test(line));
        if (ordered || unordered) {
          const List = ordered ? 'ol' : 'ul';
          return <List key={index} className={`space-y-2 pl-6 text-[15px] leading-7 text-[#c2c0c0] ${ordered ? 'list-decimal' : 'list-disc'}`} data-testid={`article-list-${index}`}>
            {block.split('\n').map((line, itemIndex) => <li key={itemIndex}>{inlineMarkup(line.replace(/^\s*(?:\d+\.|[-*])\s+/, ''), `${index}-${itemIndex}`)}</li>)}
          </List>;
        }
        return <p key={index} className="max-w-[760px] text-[15px] leading-7 text-[#c2c0c0]" data-testid={`article-paragraph-${index}`}>{block.split('\n').map((line, lineIndex) => <span key={lineIndex}>{lineIndex > 0 && <br />}{inlineMarkup(line, `${index}-${lineIndex}`)}</span>)}</p>;
      })}
    </div>
  </section>;
}

function inlineMarkup(text: string, key: string): ReactNode {
  const tokens = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_|__[^_]+__|\+\+[^+]+\+\+)/g);
  return tokens.map((token, index) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
    if (link) {
      const href = safeLinkHref(link[2]);
      return href
        ? <a key={`${key}-${index}`} href={href} target={/^https?:\/\//i.test(href) ? '_blank' : undefined} rel={/^https?:\/\//i.test(href) ? 'noopener noreferrer' : undefined} className="text-[#f9be4b] underline decoration-[#f9be4b]/40 underline-offset-2 hover:decoration-[#f9be4b]">{inlineMarkup(link[1], `${key}-${index}-link`)}</a>
        : link[1];
    }
    if (token.startsWith('++') && token.endsWith('++')) return <u key={`${key}-${index}`}>{token.slice(2, -2)}</u>;
    if (token.startsWith('**') || token.startsWith('__')) return <strong key={`${key}-${index}`}>{token.slice(2, -2)}</strong>;
    if ((token.startsWith('*') && token.endsWith('*')) || (token.startsWith('_') && token.endsWith('_'))) return <em key={`${key}-${index}`}>{token.slice(1, -1)}</em>;
    return token;
  });
}

function safeLinkHref(value: string): string {
  const href = value.trim();
  return /^(https?:\/\/|mailto:|\/(?!\/)|#|\.\.?\/)/i.test(href) ? href : '';
}