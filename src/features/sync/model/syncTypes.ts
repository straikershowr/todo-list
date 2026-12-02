import type { BoardList } from '../../board/model/board';

export interface CloudSnapshot { revision: number; lists: BoardList[] }
export interface SyncCache {
  lists: BoardList[];
  base: CloudSnapshot | null;
  importLocal: boolean;
}
export type SyncStatus = 'loading' | 'syncing' | 'saved' | 'error';

/** Облачный адаптер отделён от алгоритма, чтобы проверять два устройства без настоящего аккаунта. */
export interface BoardTransport {
  read(): Promise<CloudSnapshot | null>;
  write(expectedRevision: number | null, lists: BoardList[]): Promise<CloudSnapshot | null>;
  subscribe(onChange: () => void): () => void;
}
