'use client';

import { useRef, useState } from 'react';
import {
  FileText,
  History,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api, type DocumentItem, type User } from '@/lib/api';

interface DocumentSidebarProps {
  user: User;
  documents: DocumentItem[];
  loading: boolean;
  selectedDocName: string | null;
  onSelectDoc: (filename: string | null) => void;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

export function DocumentSidebar({
  user,
  documents,
  loading,
  selectedDocName,
  onSelectDoc,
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
      const res = await api.uploadDocument(file, replaceId);
      onSelectDoc(res.document.filename);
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
    <aside className="flex h-full w-full flex-col border-b border-neutral-200 bg-neutral-50 transition-colors duration-200 dark:border-neutral-800 dark:bg-neutral-900/70 md:w-80 md:border-b-0 md:border-r lg:w-96">
      <div className="flex items-center justify-between border-b border-neutral-200 bg-white px-5 py-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-950">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-black dark:bg-white" />
            <h1 className="truncate text-sm font-semibold text-black dark:text-white">DocuChat</h1>
          </div>
          <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title="Sign out"
          className="rounded-xl border border-transparent p-2 text-neutral-500 transition-all duration-150 hover:border-neutral-200 hover:bg-neutral-100 hover:text-black hover:shadow-sm dark:text-neutral-400 dark:hover:border-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-white"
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
          className="group flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-white px-4 py-5 text-center shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-black hover:bg-neutral-100/70 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 dark:border-neutral-700 dark:bg-neutral-950 dark:hover:border-white dark:hover:bg-neutral-900"
        >
          {uploading ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-black dark:text-white" />
              <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                Extracting tables &amp; indexing vectors...
              </span>
              <div className="shimmer-bar h-1.5 w-36 animate-shimmer rounded-full" />
            </>
          ) : (
            <>
              <div
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-black text-white shadow-sm transition-transform duration-150 group-hover:scale-105 dark:bg-white dark:text-black"
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <g className="animate-upload-float">
                    <path d="M12 3v12" />
                    <path d="m17 8-5-5-5 5" />
                  </g>
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                </svg>
              </div>
              <div>
                <p className="text-xs font-medium text-black dark:text-white">Upload PDF Document</p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Up to 25MB · Same filename creates v2
                </p>
              </div>
            </>
          )}
        </button>

        {error && (
          <div className="mt-3 rounded-xl border border-neutral-900 bg-neutral-100 px-3 py-2 text-xs text-neutral-900 shadow-sm dark:border-neutral-200 dark:bg-neutral-800 dark:text-white">
            {error}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Active Documents ({activeDocs.length})
          </span>
          {activeDocs.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectDoc(null)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                selectedDocName === null
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'text-neutral-500 hover:bg-neutral-200/70 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white'
              }`}
            >
              All Docs
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2].map((i) => (
              <div key={i} className="shimmer-bar h-20 animate-shimmer rounded-xl" />
            ))}
          </div>
        ) : activeDocs.length === 0 ? (
          <div className="rounded-xl border border-neutral-200 bg-white p-4 text-center text-xs text-neutral-500 shadow-sm dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-400">
            No active PDFs yet. Upload a document to start chatting.
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeDocs.map((doc) => {
              const isSelected = selectedDocName === doc.filename;
              return (
              <div
                key={doc.id}
                onClick={() => onSelectDoc(doc.filename)}
                className={`animate-fade-slide-up cursor-pointer rounded-xl border p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  isSelected
                    ? 'border-black bg-neutral-100/90 ring-1 ring-black dark:border-white dark:bg-neutral-900 dark:ring-white'
                    : 'border-neutral-200 bg-white hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-neutral-600'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-black dark:text-white" />
                    <div className="min-w-0">
                      <p
                        className="truncate text-xs font-medium text-black dark:text-white"
                        title={doc.filename}
                      >
                        {doc.filename}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span className="rounded-md bg-black px-1.5 py-0.5 font-medium text-white dark:bg-white dark:text-black">
                          v{doc.version}
                        </span>
                        <span>
                          {doc.page_count} {doc.page_count === 1 ? 'page' : 'pages'}
                        </span>
                        <span>·</span>
                        <span>{formatBytes(doc.file_size)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className="mt-3 flex items-center justify-end gap-1.5 border-t border-neutral-100 pt-2 dark:border-neutral-800"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setReplaceTargetId(doc.id);
                      replaceInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-neutral-600 transition-all duration-150 hover:bg-neutral-100 hover:text-black hover:shadow-sm dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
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
                        className="inline-flex items-center gap-1 rounded-lg bg-black px-2 py-1 text-[11px] font-medium text-white shadow-sm transition-all duration-150 hover:bg-neutral-800 hover:shadow dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                      >
                        {deletingId === doc.id && <Loader2 className="h-3 w-3 animate-spin" />}
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg px-2 py-1 text-[11px] text-neutral-500 transition hover:bg-neutral-100 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(doc.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-neutral-600 transition-all duration-150 hover:bg-neutral-100 hover:text-black hover:shadow-sm dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )}

        {supersededDocs.length > 0 && (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => setShowSuperseded((s) => !s)}
              className="flex w-full items-center justify-between rounded-lg px-1.5 py-1 text-[11px] font-medium text-neutral-500 transition hover:bg-neutral-100 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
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
                    className="flex items-center justify-between rounded-lg border border-neutral-200 bg-white px-3 py-2 text-[11px] text-neutral-500 shadow-sm dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-400"
                  >
                    <span className="truncate">{doc.filename}</span>
                    <span className="shrink-0 rounded bg-neutral-200 px-1.5 py-0.5 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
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
