'use client';

import { useRef, useState } from 'react';
import {
  FileText,
  History,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, type DocumentItem, type User } from '@/lib/api';

interface DocumentSidebarProps {
  user: User;
  documents: DocumentItem[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

export function DocumentSidebar({
  user,
  documents,
  loading,
  onRefresh,
  onLogout,
}: DocumentSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSuperseded, setShowSuperseded] = useState(false);

  const activeDocs = documents.filter((d) => d.is_active);
  const supersededDocs = documents.filter((d) => !d.is_active);

  async function handleUpload(file: File, replaceId?: string) {
    setError(null);
    setUploading(true);
    try {
      await api.uploadDocument(file, replaceId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      setReplaceTargetId(null);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setDeletingId(id);
    try {
      await api.deleteDocument(id);
      setConfirmDeleteId(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <aside className="flex h-full w-full flex-col border-b border-slate-800/80 bg-slate-900/70 backdrop-blur-xl md:w-80 md:border-b-0 md:border-r lg:w-96">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <h1 className="truncate text-sm font-semibold text-white">DocuChat</h1>
          </div>
          <p className="truncate text-xs text-slate-400">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title="Sign out"
          className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      <div className="p-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleUpload(file);
          }}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file && replaceTargetId) void handleUpload(file, replaceTargetId);
          }}
        />

        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="group flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950/50 px-4 py-5 text-center transition hover:border-indigo-500/70 hover:bg-indigo-500/5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {uploading ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
              <span className="text-xs font-medium text-indigo-300">
                Extracting tables &amp; indexing vectors...
              </span>
              <div className="shimmer-bar h-1.5 w-36 animate-shimmer rounded-full" />
            </>
          ) : (
            <>
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400 transition group-hover:scale-105">
                <Upload className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-200">Upload PDF Document</p>
                <p className="text-[11px] text-slate-500">
                  Up to 25MB · Same filename creates v2
                </p>
              </div>
            </>
          )}
        </button>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Active Documents ({activeDocs.length})
          </span>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2].map((i) => (
              <div key={i} className="shimmer-bar h-20 animate-shimmer rounded-xl" />
            ))}
          </div>
        ) : activeDocs.length === 0 ? (
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 p-4 text-center text-xs text-slate-500">
            No active PDFs yet. Upload a document to start chatting.
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeDocs.map((doc) => (
              <div
                key={doc.id}
                className="animate-fade-slide-up rounded-xl border border-slate-800 bg-slate-950/60 p-3 transition hover:border-slate-700"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-100" title={doc.filename}>
                        {doc.filename}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                          v{doc.version}
                        </span>
                        <span>{doc.page_count} {doc.page_count === 1 ? 'page' : 'pages'}</span>
                        <span>·</span>
                        <span>{formatBytes(doc.file_size)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-slate-800/70 pt-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setReplaceTargetId(doc.id);
                      replaceInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
                  >
                    <RefreshCw className="h-3 w-3" />
                    New version
                  </button>

                  {confirmDeleteId === doc.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={deletingId === doc.id}
                        onClick={() => void handleDelete(doc.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-medium text-white transition hover:bg-rose-500"
                      >
                        {deletingId === doc.id && <Loader2 className="h-3 w-3 animate-spin" />}
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(doc.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-400 transition hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {supersededDocs.length > 0 && (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => setShowSuperseded((s) => !s)}
              className="flex w-full items-center justify-between text-[11px] font-medium text-slate-500 hover:text-slate-300"
            >
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" />
                Superseded Versions ({supersededDocs.length})
              </span>
              <span>{showSuperseded ? 'Hide' : 'Show'}</span>
            </button>

            {showSuperseded && (
              <div className="mt-2 space-y-1.5">
                {supersededDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800/60 bg-slate-950/30 px-3 py-2 text-[11px] text-slate-500"
                  >
                    <span className="truncate">{doc.filename}</span>
                    <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-slate-400">
                      v{doc.version} (inactive)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
