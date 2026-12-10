import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Restrict link/image URLs to safe protocols so untrusted Markdown cannot
 * inject javascript:, data:, or vbscript: URIs.
 */
function safeUrlTransform(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed, 'https://tripdna.local');
    if (['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Reusable, XSS-safe Markdown renderer styled with TripDNA's editorial
 * forest-green, ivory, sand, and terracotta palette.
 * Raw HTML is NOT executed (no rehype-raw plugin is enabled).
 */
export default function MarkdownResponse({ content = '', compact = false, className = '' }) {
  if (!content || typeof content !== 'string') return null;

  // Normalize harmless <br> line-breaks sometimes emitted inside GFM table cells
  // while keeping raw HTML execution completely disabled (no rehype-raw plugin).
  const normalizedContent = content.replace(/<br\s*\/?>/gi, ' · ');

  const headingSpacing = compact ? 'mt-3 mb-1.5 first:mt-0' : 'mt-4 mb-2 first:mt-0';
  const paragraphSpacing = compact ? 'my-1.5 first:mt-0 last:mb-0' : 'my-2.5 first:mt-0 last:mb-0';
  const listSpacing = compact ? 'my-1.5 space-y-1 pl-4' : 'my-2.5 space-y-1.5 pl-5';

  const components = {
    h1: ({ children }) => (
      <h1
        className={`font-editorial font-semibold text-[#142D27] dark:text-[#F6F3EB] tracking-tight ${
          compact ? 'text-xl' : 'text-2xl sm:text-[1.7rem]'
        } ${headingSpacing}`}
      >
        {children}
      </h1>
    ),
    h2: ({ children }) => (
      <h2
        className={`font-editorial font-semibold text-[#142D27] dark:text-[#F6F3EB] tracking-tight ${
          compact ? 'text-lg' : 'text-xl sm:text-2xl'
        } ${headingSpacing}`}
      >
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3
        className={`font-editorial font-semibold text-[#142D27] dark:text-[#E3D7C5] ${
          compact ? 'text-base' : 'text-lg sm:text-xl'
        } ${headingSpacing}`}
      >
        {children}
      </h3>
    ),
    h4: ({ children }) => (
      <h4
        className={`font-semibold text-[#C7754E] uppercase tracking-wider ${
          compact ? 'text-[11px]' : 'text-xs'
        } ${headingSpacing}`}
      >
        {children}
      </h4>
    ),
    p: ({ children }) => (
      <p className={`leading-relaxed text-[#171A18] dark:text-[#ECE7DC] ${paragraphSpacing}`}>
        {children}
      </p>
    ),
    strong: ({ children }) => (
      <strong className="font-semibold text-[#142D27] dark:text-[#FCFBF8]">{children}</strong>
    ),
    em: ({ children }) => (
      <em className="italic text-[#48504B] dark:text-[#D9D2C5]">{children}</em>
    ),
    ul: ({ children }) => (
      <ul className={`list-disc marker:text-[#C7754E] ${listSpacing}`}>{children}</ul>
    ),
    ol: ({ children }) => (
      <ol className={`list-decimal marker:text-[#C7754E] marker:font-semibold ${listSpacing}`}>
        {children}
      </ol>
    ),
    li: ({ children }) => (
      <li className="leading-relaxed text-[#171A18] dark:text-[#ECE7DC] pl-1">{children}</li>
    ),
    hr: () => (
      <hr
        className={`${
          compact ? 'my-3' : 'my-4'
        } border-0 border-t border-[#CBB89E]/60 dark:border-[#CBB89E]/20`}
      />
    ),
    blockquote: ({ children }) => (
      <blockquote className="my-2.5 border-l-2 border-[#C7754E] bg-[#EFEAE0]/60 dark:bg-[#142D27]/50 px-3.5 py-2 rounded-r-xl text-[#48504B] dark:text-[#D9D2C5] italic">
        {children}
      </blockquote>
    ),
    table: ({ children }) => (
      <div className="my-3 w-full overflow-x-auto rounded-xl border border-[#CBB89E]/50 dark:border-[#CBB89E]/20 bg-[#FCFBF8] dark:bg-[#171A18]/60">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">{children}</table>
      </div>
    ),
    thead: ({ children }) => (
      <thead className="bg-[#142D27] text-[#F6F3EB] dark:bg-[#1D3E36]">{children}</thead>
    ),
    tbody: ({ children }) => (
      <tbody className="divide-y divide-[#CBB89E]/35 dark:divide-[#CBB89E]/15">{children}</tbody>
    ),
    tr: ({ children }) => (
      <tr className="hover:bg-[#EFEAE0]/50 dark:hover:bg-[#1D2421]/60 transition-colors">
        {children}
      </tr>
    ),
    th: ({ children }) => (
      <th className="px-3 py-2 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="px-3 py-2 text-[#171A18] dark:text-[#ECE7DC] align-top">{children}</td>
    ),
    code: ({ inline, className: codeClass, children, ...props }) => {
      const isBlock = !inline && Boolean(codeClass);
      if (isBlock) {
        return (
          <code
            className="block font-mono text-xs leading-relaxed text-[#F6F3EB]"
            {...props}
          >
            {children}
          </code>
        );
      }
      return (
        <code
          className="rounded-md bg-[#EFEAE0] dark:bg-[#142D27] px-1.5 py-0.5 font-mono text-[0.85em] text-[#142D27] dark:text-[#E3D7C5]"
          {...props}
        >
          {children}
        </code>
      );
    },
    pre: ({ children }) => (
      <pre className="my-2.5 overflow-x-auto rounded-xl bg-[#142D27] p-3 text-xs text-[#F6F3EB] border border-[#CBB89E]/25">
        {children}
      </pre>
    ),
    a: ({ href, children }) => {
      const safeHref = safeUrlTransform(href);
      if (!safeHref) {
        return <span className="underline decoration-dotted">{children}</span>;
      }
      return (
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[#C7754E] underline decoration-[#C7754E]/50 underline-offset-2 hover:text-[#B2623D]"
        >
          {children}
        </a>
      );
    },
  };

  return (
    <div
      className={`tripdna-markdown break-words ${
        compact ? 'text-[13px]' : 'text-sm'
      } ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={safeUrlTransform}
        components={components}
      >
        {normalizedContent}
      </ReactMarkdown>
    </div>
  );
}
