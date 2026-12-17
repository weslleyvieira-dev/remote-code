import { useEffect, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import Markdown from "react-markdown";
import type { BundledLanguage, ThemedToken } from "shiki";

interface CodeBlockProps {
  language?: string | undefined;
  code: string;
}

function getResolvedTheme(): "light" | "dark" {
  if (typeof document === "undefined") {
    return "dark";
  }
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function CodeBlock({ language, code }: CodeBlockProps) {
  const [tokens, setTokens] = useState<ThemedToken[][] | null>(null);

  useEffect(() => {
    if (!language) {
      setTokens(null);
      return;
    }

    let cancelled = false;
    const theme = getResolvedTheme() === "light" ? "github-light" : "github-dark";

    void import("shiki")
      .then(({ codeToTokens }) =>
        codeToTokens(code, {
          lang: language as BundledLanguage,
          theme,
        })
      )
      .then((result) => {
        if (!cancelled) {
          setTokens(result.tokens);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTokens(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code, language]);

  return (
    <pre
      className="my-2 overflow-x-auto rounded-lg border p-3 text-xs leading-relaxed"
      style={{
        backgroundColor: "var(--bg)",
        borderColor: "var(--border)",
        color: "var(--fg)",
      }}
    >
      {language ? (
        <div
          className="mb-1.5 text-[10px] font-medium uppercase tracking-wide"
          style={{ color: "var(--muted)" }}
        >
          {language}
        </div>
      ) : null}
      <code>
        {tokens
          ? tokens.map((line, lineIndex) => (
              <span key={lineIndex} className="block">
                {line.length === 0 ? "\n" : null}
                {line.map((token, tokenIndex) => (
                  <span key={tokenIndex} style={token.color ? { color: token.color } : undefined}>
                    {token.content}
                  </span>
                ))}
              </span>
            ))
          : code}
      </code>
    </pre>
  );
}

function extractText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join("");
  }
  return "";
}

function MarkdownCode({ className, children, ...props }: ComponentPropsWithoutRef<"code">) {
  const match = /language-([\w-]+)/.exec(className ?? "");
  const raw = extractText(children).replace(/\n$/, "");
  const isBlock = Boolean(match) || raw.includes("\n");

  if (!isBlock) {
    return (
      <code
        {...props}
        className="rounded px-1 py-0.5 text-xs"
        style={{
          backgroundColor: "var(--bg)",
          color: "var(--fg)",
        }}
      >
        {children}
      </code>
    );
  }

  return <CodeBlock language={match?.[1]} code={raw} />;
}

export interface MarkdownContentProps {
  content: string;
}

export function MarkdownContent({ content }: MarkdownContentProps) {
  return (
    <div className="space-y-2 break-words text-sm leading-relaxed">
      <Markdown
        components={{
          code: MarkdownCode,
          pre: ({ children }) => <>{children}</>,
          p: ({ children }) => <p className="whitespace-pre-wrap">{children}</p>,
          ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="underline"
              style={{ color: "var(--accent)" }}
            >
              {children}
            </a>
          ),
          blockquote: ({ children }) => (
            <blockquote
              className="border-l-2 pl-3 text-sm"
              style={{
                borderColor: "var(--border)",
                color: "var(--muted)",
              }}
            >
              {children}
            </blockquote>
          ),
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}
