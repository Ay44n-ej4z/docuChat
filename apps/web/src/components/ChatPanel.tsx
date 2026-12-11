'use client';

import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api, type Citation } from '@/lib/api';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ThreeBookIcon } from '@/components/ThreeBookIcon';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: Citation[];
}

interface ChatPanelProps {
  hasActiveDocs: boolean;
  selectedDocName: string | null;
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function ChatPanel({ hasActiveDocs, selectedDocName }: ChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [expandedCitation, setExpandedCitation] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingHistory(true);
    setExpandedCitation(null);
    api
      .getChatHistory(selectedDocName)
      .then((res) => {
        if (cancelled) return;
        setMessages(
          res.messages.map((m) => ({
            id: m.id,
            role: m.role,
            text: m.text,
            citations: Array.isArray(m.citations) ? m.citations : [],
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setMessages([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDocName]);

  async function handleClearHistory() {
    if (asking || messages.length === 0) return;
    try {
      await api.clearChatHistory(selectedDocName);
      setMessages([]);
    } catch {
      // ignore
    }
  }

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
      const res = await api.askQuestion(trimmed, selectedDocName);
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
    <main className="flex flex-1 flex-col overflow-hidden bg-white transition-colors duration-200 dark:bg-neutral-950">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-3.5 shadow-sm dark:border-neutral-800 dark:bg-neutral-950">
        <div className="flex min-w-0 items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
          <Sparkles className="h-4 w-4 shrink-0 text-black dark:text-white" />
          <span className="truncate font-medium text-black dark:text-white">
            {selectedDocName ? `Chat: ${selectedDocName}` : 'Grounded Document Q&A'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearHistory()}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear chat
            </button>
          )}
          <ThemeToggle />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        {loadingHistory ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto mt-16 max-w-lg animate-fade-slide-up text-center">
            <ThreeBookIcon />
            <h2 className="text-lg font-semibold text-black dark:text-white">
              Ask your documents anything
            </h2>
            <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
              {hasActiveDocs
                ? 'Ask a question below to get answers with page citations from your uploaded PDFs.'
                : 'Upload a PDF on the left to start asking questions.'}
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
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed transition-shadow duration-150 ${
                    msg.role === 'user'
                      ? 'bg-black text-white shadow-md shadow-black/15 dark:bg-white dark:text-black dark:shadow-white/10'
                      : 'border border-neutral-200 bg-neutral-50 text-neutral-900 shadow-sm hover:shadow-md dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-3 border-t border-neutral-200 pt-2.5 dark:border-neutral-800">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Sources ({msg.citations.length})
                      </p>
                      <div className="space-y-1.5">
                        {msg.citations.map((cit, idx) => {
                          const key = `${msg.id}-${idx}`;
                          const open = expandedCitation === key;
                          return (
                            <div
                              key={key}
                              className="rounded-lg border border-neutral-200 bg-white text-xs shadow-sm transition-all duration-150 hover:border-neutral-400 hover:shadow dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-neutral-600"
                            >
                              <button
                                type="button"
                                onClick={() => setExpandedCitation(open ? null : key)}
                                className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-neutral-700 transition hover:text-black dark:text-neutral-300 dark:hover:text-white"
                              >
                                <span className="truncate font-medium">
                                  {cit.documentName}{' '}
                                  <span className="text-neutral-500 dark:text-neutral-400">
                                    · p. {cit.pageNumber}
                                  </span>
                                </span>
                                {open ? (
                                  <ChevronUp className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" />
                                )}
                              </button>
                              {open && (
                                <div className="border-t border-neutral-100 px-2.5 py-2 font-mono text-[11px] text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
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
                <div className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-600 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
                  <div className="flex gap-1">
                    <span className="h-2 w-2 animate-bounce rounded-full bg-black [animation-delay:-0.2s] dark:bg-white" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-black [animation-delay:-0.1s] dark:bg-white" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-black dark:bg-white" />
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
        className="border-t border-neutral-200 bg-white px-4 py-4 transition-colors duration-200 dark:border-neutral-800 dark:bg-neutral-950 sm:px-8"
      >
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-neutral-300 bg-white p-2 shadow-md transition-all duration-200 hover:border-neutral-400 hover:shadow-lg focus-within:border-black focus-within:shadow-lg focus-within:ring-2 focus-within:ring-black/10 dark:border-neutral-700 dark:bg-neutral-900 dark:hover:border-neutral-500 dark:focus-within:border-white dark:focus-within:ring-white/15">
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
            className="max-h-36 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-black placeholder-neutral-400 outline-none dark:text-white dark:placeholder-neutral-500"
          />
          <button
            type="submit"
            disabled={asking || !input.trim()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black text-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:bg-neutral-800 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </main>
  );
}
