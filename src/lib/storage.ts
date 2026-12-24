import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DocPackage } from '../types';

export interface StoredDocument {
  id: string;
  name: string;
  data: DocPackage;
  createdAt: number;
  updatedAt: number;
  size: number;
}

export interface StoredVersion {
  id: string;
  docId: string;
  name: string;
  data: DocPackage;
  savedAt: number;
  reason: string;
}

export interface RecoverySnapshot {
  id: string;
  docId: string | null;
  name: string;
  data: DocPackage;
  savedAt: number;
  dirty: boolean;
}

export interface StoredTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  data: DocPackage;
  createdAt: number;
  custom: true;
}

interface WRPDB extends DBSchema {
  documents: {
    key: string;
    value: StoredDocument;
    indexes: { 'by-updated': number };
  };
  versions: {
    key: string;
    value: StoredVersion;
    indexes: { 'by-doc': string; 'by-saved': number };
  };
  recovery: {
    key: string;
    value: RecoverySnapshot;
  };
  templates: {
    key: string;
    value: StoredTemplate;
  };
}

const DB_NAME = 'word-rebuild-pro';
const DB_VERSION = 1;
let dbPromise: Promise<IDBPDatabase<WRPDB>> | null = null;

function hasIDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

export function getDB(): Promise<IDBPDatabase<WRPDB>> {
  if (!dbPromise) {
    dbPromise = openDB<WRPDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('documents')) {
          const docs = db.createObjectStore('documents', { keyPath: 'id' });
          docs.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('versions')) {
          const versions = db.createObjectStore('versions', { keyPath: 'id' });
          versions.createIndex('by-doc', 'docId');
          versions.createIndex('by-saved', 'savedAt');
        }
        if (!db.objectStoreNames.contains('recovery')) db.createObjectStore('recovery', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('templates')) db.createObjectStore('templates', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

/** Used by tests to guarantee isolation. */
export async function resetDatabaseForTests(): Promise<void> {
  if (dbPromise) {
    try {
      (await dbPromise).close();
    } catch {
      /* ignore */
    }
    dbPromise = null;
  }
  if (hasIDB()) {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  }
}

export async function saveDocumentToLibrary(id: string, name: string, data: DocPackage, existingCreatedAt?: number): Promise<StoredDocument> {
  const db = await getDB();
  const now = Date.now();
  const existing = await db.get('documents', id);
  const record: StoredDocument = {
    id,
    name,
    data: JSON.parse(JSON.stringify(data)),
    createdAt: existing?.createdAt ?? existingCreatedAt ?? now,
    updatedAt: now,
    size: new Blob([JSON.stringify(data)]).size,
  };
  await db.put('documents', record);
  return record;
}

export async function listDocuments(): Promise<StoredDocument[]> {
  if (!hasIDB()) return [];
  try {
    const db = await getDB();
    const docs = await db.getAll('documents');
    return docs.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function getDocument(id: string): Promise<StoredDocument | undefined> {
  try {
    const db = await getDB();
    return await db.get('documents', id);
  } catch {
    return undefined;
  }
}

export async function deleteDocumentFromLibrary(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('documents', id);
  const versions = await db.getAllFromIndex('versions', 'by-doc', id);
  await Promise.all(versions.map((v) => db.delete('versions', v.id)));
}

export async function saveRecovery(snapshot: RecoverySnapshot): Promise<void> {
  if (!hasIDB()) return;
  try {
    const db = await getDB();
    await db.put('recovery', snapshot);
  } catch {
    /* storage can be unavailable in private windows */
  }
}

export async function getRecovery(): Promise<RecoverySnapshot | undefined> {
  if (!hasIDB()) return undefined;
  try {
    const db = await getDB();
    return await db.get('recovery', 'current');
  } catch {
    return undefined;
  }
}

export async function clearRecovery(): Promise<void> {
  if (!hasIDB()) return;
  try {
    const db = await getDB();
    await db.delete('recovery', 'current');
  } catch {
    /* ignore */
  }
}

export async function markRecoveryClean(): Promise<void> {
  const snap = await getRecovery();
  if (snap) await saveRecovery({ ...snap, dirty: false, savedAt: Date.now() });
}

export async function addVersion(docId: string, name: string, data: DocPackage, reason = 'Handmatig opgeslagen'): Promise<StoredVersion> {
  const db = await getDB();
  const version: StoredVersion = {
    id: `ver-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    docId,
    name,
    data: JSON.parse(JSON.stringify(data)),
    savedAt: Date.now(),
    reason,
  };
  await db.put('versions', version);
  const all = await db.getAllFromIndex('versions', 'by-doc', docId);
  all.sort((a, b) => b.savedAt - a.savedAt);
  for (const old of all.slice(16)) await db.delete('versions', old.id);
  return version;
}

export async function listVersions(docId: string): Promise<StoredVersion[]> {
  if (!hasIDB()) return [];
  try {
    const db = await getDB();
    const all = await db.getAllFromIndex('versions', 'by-doc', docId);
    return all.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function deleteVersion(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('versions', id);
}

export async function saveCustomTemplate(template: StoredTemplate): Promise<void> {
  const db = await getDB();
  await db.put('templates', template);
}

export async function listCustomTemplates(): Promise<StoredTemplate[]> {
  if (!hasIDB()) return [];
  try {
    const db = await getDB();
    const list = await db.getAll('templates');
    return list.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteCustomTemplate(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('templates', id);
}
