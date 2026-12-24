// The family's own songs, kept in this browser's storage on this device and nowhere else.
import type { Heard } from './rhythm-listen';

export interface Own { id: string; name: string; file: Blob; heard: Heard }

const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const ask = indexedDB.open('justplay-songs', 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore('songs', { keyPath: 'id' });
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => fail(ask.error);
  });
async function run<T>(mode: IDBTransactionMode, work: (songs: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try {
    return await new Promise<T>((done, fail) => {
      const job = db.transaction('songs', mode);
      const ask = work(job.objectStore('songs'));
      job.oncomplete = () => done(ask.result);
      job.onerror = job.onabort = () => fail(job.error);
    });
  } finally {
    db.close();
  }
}

export const shelf = {
  /** Empty if this browser can't keep files, as in some private windows. */
  all: () => run<Own[]>('readonly', (songs) => songs.getAll()).catch(() => [] as Own[]),
  /** False if there was no room to keep it. */
  add: (song: Own) => run('readwrite', (songs) => songs.put(song)).then(() => true, () => false),
  remove: (id: string) => run('readwrite', (songs) => songs.delete(id)).then(() => true, () => false),
};
