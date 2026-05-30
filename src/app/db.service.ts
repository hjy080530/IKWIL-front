import { Injectable } from '@angular/core';

export interface VisitRecord {
  id?: number;
  url: string;
  title: string;
  visitedAt: number;
  category: string | null;
  keywords: string[] | null;
}

const DB_NAME = 'browse-insight';
const STORE = 'visits';

@Injectable({ providedIn: 'root' })
export class DbService {
  private db: IDBDatabase | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
          store.createIndex('visitedAt', 'visitedAt');
          store.createIndex('category', 'category');
        }
      };
      req.onsuccess = () => { this.db = req.result; resolve(this.db); };
      req.onerror = () => reject(req.error);
    });
  }

  async getAll(period: 'today' | 'week' | 'month'): Promise<VisitRecord[]> {
    const db = await this.open();
    const cutoff = this.cutoff(period);
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result as VisitRecord[]).filter(r => r.visitedAt >= cutoff));
      req.onerror = () => reject(req.error);
    });
  }

  async getUnanalyzed(): Promise<VisitRecord[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result as VisitRecord[]).filter(r => r.category == null));
      req.onerror = () => reject(req.error);
    });
  }

  async updateAnalyzed(id: number, data: { category: string; keywords: string[] }): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
      const get = store.get(id);
      get.onsuccess = () => {
        const put = store.put({ ...get.result, ...data });
        put.onsuccess = () => resolve();
        put.onerror = () => reject(put.error);
      };
      get.onerror = () => reject(get.error);
    });
  }

  private cutoff(period: 'today' | 'week' | 'month'): number {
    const now = new Date();
    if (period === 'today') {
      return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    }
    const d = new Date(now);
    if (period === 'week') d.setDate(d.getDate() - 7);
    else d.setMonth(d.getMonth() - 1);
    return d.getTime();
  }
}
