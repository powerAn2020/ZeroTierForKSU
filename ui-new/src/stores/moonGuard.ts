import { get, writable } from 'svelte/store';
import { MoonGuardApi, MoonGuardApiError } from '@/api/moonGuard';
import { appStore } from './app';
import type { MoonGuardServer, MoonGuardStatus } from '@/types/zerotier';

export interface MoonGuardState {
  servers: MoonGuardServer[];
  loaded: boolean;
  loading: boolean;
  statusById: Record<string, MoonGuardStatus>;
  loadingById: Record<string, boolean>;
  errorById: Record<string, MoonGuardApiError | Error | null>;
  authErrorById: Record<string, boolean>;
}

function generateServerId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `mg_${Date.now().toString(36)}_${rand}`;
}

function createMoonGuardStore() {
  const store = writable<MoonGuardState>({
    servers: [],
    loaded: false,
    loading: false,
    statusById: {},
    loadingById: {},
    errorById: {},
    authErrorById: {},
  });

  const { subscribe, update } = store;
  let loadServersPromise: Promise<MoonGuardServer[]> | null = null;

  return {
    subscribe,

    async loadServers(force = false): Promise<MoonGuardServer[]> {
      const current = get(store);
      if (current.loaded && !force) return current.servers;
      if (loadServersPromise) return loadServersPromise;

      update((s) => ({ ...s, loading: true }));
      loadServersPromise = (async () => {
        try {
          const servers = await MoonGuardApi.getServers();
          update((s) => ({ ...s, servers, loaded: true, loading: false }));
          return servers;
        } catch (e) {
          update((s) => ({ ...s, loaded: true, loading: false }));
          throw e;
        } finally {
          loadServersPromise = null;
        }
      })();
      return loadServersPromise;
    },

    async addServer(input: Omit<MoonGuardServer, 'id' | 'createdAt'>): Promise<MoonGuardServer> {
      const current = get(store);
      const created: MoonGuardServer = {
        ...input,
        id: generateServerId(),
        moonId: input.moonId ? input.moonId.trim().toLowerCase() : undefined,
        createdAt: Date.now(),
      };
      const next = [...current.servers, created];
      await MoonGuardApi.saveServers(next);
      update((s) => ({ ...s, servers: next, loaded: true }));
      return created;
    },

    async updateServer(
      id: string,
      patch: Partial<Omit<MoonGuardServer, 'id'>>,
    ): Promise<MoonGuardServer | null> {
      const current = get(store);
      const idx = current.servers.findIndex((item) => item.id === id);
      if (idx < 0) return null;
      const updatedServer: MoonGuardServer = {
        ...current.servers[idx],
        ...patch,
        moonId:
          patch.moonId !== undefined
            ? patch.moonId.trim().toLowerCase() || undefined
            : current.servers[idx].moonId,
      };
      const next = [...current.servers];
      next[idx] = updatedServer;
      await MoonGuardApi.saveServers(next);
      update((s) => ({
        ...s,
        servers: next,
        errorById: { ...s.errorById, [id]: null },
        authErrorById: { ...s.authErrorById, [id]: false },
      }));
      return updatedServer;
    },

    async deleteServer(id: string): Promise<void> {
      const current = get(store);
      const next = current.servers.filter((item) => item.id !== id);
      await MoonGuardApi.saveServers(next);
      update((s) => {
        const statusById = { ...s.statusById };
        const loadingById = { ...s.loadingById };
        const errorById = { ...s.errorById };
        const authErrorById = { ...s.authErrorById };
        delete statusById[id];
        delete loadingById[id];
        delete errorById[id];
        delete authErrorById[id];
        return {
          ...s,
          servers: next,
          statusById,
          loadingById,
          errorById,
          authErrorById,
        };
      });
    },

    async loadStatus(
      server: MoonGuardServer,
      options?: { silent?: boolean },
    ): Promise<MoonGuardStatus> {
      const silent = options?.silent ?? false;
      update((s) => ({
        ...s,
        loadingById: { ...s.loadingById, [server.id]: true },
        errorById: { ...s.errorById, [server.id]: null },
      }));
      if (!silent) appStore.setLoading(true);
      try {
        const status = await MoonGuardApi.getStatus(server);
        update((s) => ({
          ...s,
          statusById: { ...s.statusById, [server.id]: status },
          loadingById: { ...s.loadingById, [server.id]: false },
          errorById: { ...s.errorById, [server.id]: null },
          authErrorById: { ...s.authErrorById, [server.id]: false },
        }));
        return status;
      } catch (e: unknown) {
        const err = e instanceof Error ? e : new Error(String(e));
        const isAuthError = err instanceof MoonGuardApiError && err.isAuthError;
        update((s) => ({
          ...s,
          loadingById: { ...s.loadingById, [server.id]: false },
          errorById: { ...s.errorById, [server.id]: err },
          authErrorById: { ...s.authErrorById, [server.id]: isAuthError },
        }));
        throw err;
      } finally {
        if (!silent) appStore.setLoading(false);
      }
    },

    patchCachedPolicy(
      id: string,
      patch: {
        ban?: Partial<MoonGuardStatus['ban']>;
        traffic_policy?: Partial<MoonGuardStatus['traffic_policy']>;
      },
    ) {
      update((s) => {
        const existing = s.statusById[id];
        if (!existing) return s;
        return {
          ...s,
          statusById: {
            ...s.statusById,
            [id]: {
              ...existing,
              ban: patch.ban ? { ...existing.ban, ...patch.ban } : existing.ban,
              traffic_policy: patch.traffic_policy
                ? { ...existing.traffic_policy, ...patch.traffic_policy }
                : existing.traffic_policy,
            },
          },
        };
      });
    },

    clearError(id: string) {
      update((s) => ({
        ...s,
        errorById: { ...s.errorById, [id]: null },
        authErrorById: { ...s.authErrorById, [id]: false },
      }));
    },
  };
}

export const moonGuardStore = createMoonGuardStore();
