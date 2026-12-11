function getApiUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    const isLocalOrIp = hostname === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
    if (isLocalOrIp) {
      return `${protocol}//${hostname}:3500`;
    }
    return `${protocol}//api${hostname}`;
  }
  return 'http://localhost:3500';
}
const TOKEN_KEY = 'docuchat_token';

export interface User {
  id: string;
  email: string;
}

export interface DocumentItem {
  id: string;
  filename: string;
  version: number;
  is_active: boolean;
  page_count: number;
  file_size: number;
  status: string;
  error_message: string | null;
  created_at: string;
}

export interface Citation {
  documentId: string;
  documentName: string;
  pageNumber: number;
  snippet: string;
}

export interface ChatResponse {
  answer: string;
  citations: Citation[];
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${getApiUrl()}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  signup: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  listDocuments: () => request<{ documents: DocumentItem[] }>('/api/documents'),

  uploadDocument: (file: File, replaceDocumentId?: string) => {
    const form = new FormData();
    form.append('file', file);
    if (replaceDocumentId) {
      form.append('replaceDocumentId', replaceDocumentId);
    }
    return request<{ document: DocumentItem }>('/api/documents/upload', {
      method: 'POST',
      body: form,
    });
  },

  deleteDocument: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/documents/${id}`, {
      method: 'DELETE',
    }),

  askQuestion: (question: string) =>
    request<ChatResponse>('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
};
