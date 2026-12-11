'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api, getStoredToken, setStoredToken, type DocumentItem, type User } from '@/lib/api';
import { AuthCard } from '@/components/AuthCard';
import { DocumentSidebar } from '@/components/DocumentSidebar';
import { ChatPanel } from '@/components/ChatPanel';

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [selectedDocName, setSelectedDocName] = useState<string | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const res = await api.listDocuments();
      setDocuments(res.documents);
      const active = res.documents.filter((d) => d.is_active);
      setSelectedDocName((prev) => {
        if (prev && active.some((d) => d.filename === prev)) return prev;
        return active[0]?.filename ?? null;
      });
    } catch {
      setDocuments([]);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    api
      .me()
      .then((res) => {
        setUser(res.user);
        return loadDocuments();
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));
  }, [loadDocuments]);

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white dark:bg-neutral-950">
        <Loader2 className="h-7 w-7 animate-spin text-black dark:text-white" />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthCard
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          void loadDocuments();
        }}
      />
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden md:flex-row">
      <DocumentSidebar
        user={user}
        documents={documents}
        loading={loadingDocs}
        selectedDocName={selectedDocName}
        onSelectDoc={setSelectedDocName}
        onRefresh={loadDocuments}
        onLogout={() => {
          setStoredToken(null);
          setUser(null);
          setDocuments([]);
          setSelectedDocName(null);
        }}
      />
      <ChatPanel
        hasActiveDocs={documents.some((d) => d.is_active)}
        selectedDocName={selectedDocName}
      />
    </div>
  );
}
