import type { EpisodePlan } from './schema';

export type SavedEpisode = {
  id: string; updatedAt: number; plan: EpisodePlan; audio?: Blob;
};

async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('amberframe-xero-production', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('episodes', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveEpisode(episode: SavedEpisode) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('episodes', 'readwrite');
      transaction.objectStore('episodes').put(episode);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error('Local save aborted'));
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function listEpisodes() {
  const db = await database();
  try {
    return await new Promise<SavedEpisode[]>((resolve, reject) => {
      const request = db.transaction('episodes').objectStore('episodes').getAll();
      request.onsuccess = () => resolve((request.result as SavedEpisode[]).sort((a, b) => b.updatedAt - a.updatedAt));
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
