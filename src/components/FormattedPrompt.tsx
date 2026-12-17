"use client";

import React from "react";

interface FormattedPromptProps {
  text: string;
  className?: string;
}

type BlockSegment =
  | { kind: "text"; content: string }
  | { kind: "code"; lang: string; content: string };

function splitCodeBlocks(input: string): BlockSegment[] {
  const segments: BlockSegment[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        kind: "text",
        content: input.slice(lastIndex, match.index),
      });
    }
    segments.push({
      kind: "code",
      lang: (match[1] || "code").toLowerCase(),
      content: match[2].replace(/\r?\n$/, ""),
    });
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      kind: "text",
      content: input.slice(lastIndex),
    });
  }

  return segments;
}

function renderInlineCode(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`\n]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={i}
          className="font-mono text-[0.86em] bg-[#EFECE6] text-[#143D30] px-1.5 py-0.5 border border-[#E4DFD6] align-baseline"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

/**
 * Safely renders question prompts with fenced code blocks (```python ... ```)
 * and inline backtick code (`print(x)`) without dangerouslySetInnerHTML.
 */
export default function FormattedPrompt({
  text,
  className = "",
}: FormattedPromptProps) {
  const segments = splitCodeBlocks(text);

  return (
    <div className={`space-y-3 ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.kind === "code") {
          return (
            <div
              key={idx}
              className="border border-[#2A2E2C] bg-[#141716] text-[#F2F4F3] overflow-hidden not-italic"
            >
              <div className="px-3 py-1.5 border-b border-[#2A2E2C] text-[10px] font-mono uppercase tracking-[0.12em] text-[#9BA39E]">
                {seg.lang}
              </div>
              <pre className="p-3.5 text-xs sm:text-sm font-mono overflow-x-auto leading-relaxed">
                <code>{seg.content}</code>
              </pre>
            </div>
          );
        }

        const trimmed = seg.content.trim();
        if (!trimmed) return null;
        return (
          <p key={idx} className="whitespace-pre-wrap leading-relaxed">
            {renderInlineCode(seg.content)}
          </p>
        );
      })}
    </div>
  );
}
