'use client';

import { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api, type Citation } from '@/lib/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: Citation[];
}

interface ChatPanelProps {
  hasActiveDocs: boolean;
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function ChatPanel({ hasActiveDocs }: ChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [expandedCitation, setExpandedCitation] = useState<string | null>(null);

  async function sendQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || asking) return;

    const userMsg: Message = {
      id: makeId(),
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setAsking(true);

    try {
      const res = await api.askQuestion(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: makeId(),
          role: 'assistant',
          text: res.answer,
          citations: res.citations,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: makeId(),
          role: 'assistant',
          text: err instanceof Error ? `Error: ${err.message}` : 'Failed to get response.',
          citations: [],
        },
      ]);
    } finally {
      setAsking(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col overflow-hidden bg-slate-950">
      <header className="flex items-center justify-between border-b border-slate-800/80 px-6 py-3.5">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Sparkles className="h-4 w-4 text-indigo-400" />
          <span className="font-medium">Grounded Document Q&amp;A</span>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Active versions only · Anti-hallucination
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        {messages.length === 0 ? (
          <div className="mx-auto mt-16 max-w-lg animate-fade-slide-up text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <BookOpen className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-white">Ask your documents anything</h2>
            <p className="mt-2 text-sm text-slate-400">
              Answers are strictly grounded in your active PDFs with verifiable page citations.
              {!hasActiveDocs && ' Upload a PDF on the left to get started.'}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`animate-fade-slide-up flex ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/15'
                      : 'border border-slate-800 bg-slate-900/90 text-slate-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-3 border-t border-slate-800 pt-2.5">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Sources ({msg.citations.length})
                      </p>
                      <div className="space-y-1.5">
                        {msg.citations.map((cit, idx) => {
                          const key = `${msg.id}-${idx}`;
                          const open = expandedCitation === key;
                          return (
                            <div
                              key={key}
                              className="rounded-lg border border-slate-800 bg-slate-950/70 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => setExpandedCitation(open ? null : key)}
                                className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-slate-300 hover:text-white"
                              >
                                <span className="truncate font-medium">
                                  {cit.documentName}{' '}
                                  <span className="text-indigo-400">· p. {cit.pageNumber}</span>
                                </span>
                                {open ? (
                                  <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                )}
                              </button>
                              {open && (
                                <div className="border-t border-slate-800/80 px-2.5 py-2 font-mono text-[11px] text-slate-400">
                                  &ldquo;{cit.snippet}&rdquo;
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {asking && (
              <div className="animate-fade-slide-up flex justify-start">
                <div className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 px-4 py-3 text-xs text-slate-300">
                  <div className="flex gap-1">
                    <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400 [animation-delay:-0.2s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400 [animation-delay:-0.1s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400" />
                  </div>
                  <span>Searching active documents &amp; verifying citations...</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="border-t border-slate-800/80 bg-slate-950/90 px-4 py-4 sm:px-8"
      >
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-800 bg-slate-900/80 p-2 focus-within:border-indigo-500/70 focus-within:ring-2 focus-within:ring-indigo-500/20">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendQuestion(input);
              }
            }}
            placeholder={
              hasActiveDocs
                ? 'Ask a question about your active PDFs...'
                : 'Upload a PDF first, or ask a question...'
            }
            className="max-h-36 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-white placeholder-slate-500 outline-none"
          />
          <button
            type="submit"
            disabled={asking || !input.trim()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </main>
  );
}
