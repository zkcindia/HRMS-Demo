/**
 * Server-backed Document Storage Helper with IndexedDB offline fallback.
 *
 * When authenticated, uploaded documents are persisted directly to the server via
 * POST /api/v1/documents/upload (stored securely on disk in data/uploads/ and
 * tracked in the relational `uploaded_files` SQL table) and referenced via
 * `/api/v1/documents/files/<fileId>`.
 */
import { apiRequest, fetchAuthenticatedBlob, getAccessToken } from '../api/client';

const DB_NAME = 'zkc_hrms_doc_blobs_db';
const STORE_NAME = 'document_blobs';
const DB_VERSION = 1;

export const IDB_URL_PREFIX = 'idb://';
export const SERVER_DOC_URL_PREFIX = '/api/v1/documents/files/';
export const MAX_INLINE_DATA_URL_BYTES = 1.5 * 1024 * 1024;

interface StoredDocumentBlob {
  key: string;
  blob: Blob;
  name: string;
  mimeType: string;
  sizeBytes: number;
  savedAt: string;
}

function openBlobDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Failed to open persistent document storage.'));
  });
}

export function isIndexedDbDocumentUrl(url?: string | null): boolean {
  return Boolean(url && url.startsWith(IDB_URL_PREFIX));
}

export function isServerDocumentUrl(url?: string | null): boolean {
  return Boolean(url && url.startsWith(SERVER_DOC_URL_PREFIX));
}

export async function saveDocumentFileToIndexedDb(
  key: string,
  file: Blob,
  metadata: { name: string; mimeType: string; sizeBytes: number }
): Promise<string> {
  const db = await openBlobDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: StoredDocumentBlob = {
      key,
      blob: file,
      name: metadata.name,
      mimeType: metadata.mimeType,
      sizeBytes: metadata.sizeBytes,
      savedAt: new Date().toISOString(),
    };
    const req = store.put(record);
    req.onerror = () => {
      const err = req.error;
      if (err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
        reject(new Error('STORAGE_QUOTA_EXCEEDED'));
      } else {
        reject(err || new Error('Failed to persist document file.'));
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve(`${IDB_URL_PREFIX}${key}`);
    };
    tx.onerror = () => {
      const err = tx.error;
      db.close();
      if (err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
        reject(new Error('STORAGE_QUOTA_EXCEEDED'));
      } else {
        reject(err || new Error('Failed to commit document file to persistent storage.'));
      }
    };
  });
}

export async function getDocumentBlobFromIndexedDb(url: string): Promise<Blob | null> {
  if (!isIndexedDbDocumentUrl(url)) return null;
  const key = url.slice(IDB_URL_PREFIX.length);
  const db = await openBlobDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => {
      const result = req.result as StoredDocumentBlob | undefined;
      db.close();
      resolve(result?.blob ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Failed to read persisted document file.'));
    };
  });
}

export async function deleteDocumentBlobFromIndexedDb(url?: string | null): Promise<void> {
  if (!url || !isIndexedDbDocumentUrl(url)) return;
  try {
    const key = url.slice(IDB_URL_PREFIX.length);
    const db = await openBlobDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Non-fatal cleanup error
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file contents.'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file contents.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Persists a selected file directly to the backend server when authenticated
 * (`POST /api/v1/documents/upload`), returning `/api/v1/documents/files/<id>`.
 * Falls back gracefully to IndexedDB if offline.
 */
export async function persistDocumentFile(
  file: File,
  fileId: string,
  meta?: { employeeId?: string; category?: string; documentType?: string }
): Promise<string> {
  if (getAccessToken()) {
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await apiRequest<{ success: boolean; url: string }>('/api/v1/documents/upload', {
        method: 'POST',
        body: {
          employeeId: meta?.employeeId,
          category: meta?.category || 'onboarding',
          documentType: meta?.documentType || 'Employee Document',
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          contentBase64: dataUrl,
        },
      });
      if (res.ok && res.data?.url) {
        return res.data.url;
      }
    } catch {
      // Fall through to local fallback
    }
  }

  if (file.size <= MAX_INLINE_DATA_URL_BYTES) {
    try {
      return await readFileAsDataUrl(file);
    } catch {
      return await saveDocumentFileToIndexedDb(fileId, file, {
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      });
    }
  }
  return await saveDocumentFileToIndexedDb(fileId, file, {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
  });
}

/**
 * Resolves a stored document URL (`/api/v1/documents/files/...`, `data:...`, `https://...`, or `idb://...`)
 * into a displayable/downloadable URL.
 */
export async function resolveDocumentDisplayUrl(
  storedUrl?: string | null
): Promise<{ url: string; revokeRequired: boolean } | null> {
  if (!storedUrl) return null;
  if (isServerDocumentUrl(storedUrl)) {
    const blob = await fetchAuthenticatedBlob(storedUrl);
    if (!blob) return null;
    return { url: URL.createObjectURL(blob), revokeRequired: true };
  }
  if (isIndexedDbDocumentUrl(storedUrl)) {
    const blob = await getDocumentBlobFromIndexedDb(storedUrl);
    if (!blob) return null;
    return { url: URL.createObjectURL(blob), revokeRequired: true };
  }
  return { url: storedUrl, revokeRequired: false };
}
