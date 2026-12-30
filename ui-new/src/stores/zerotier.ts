import { writable } from 'svelte/store';
import type {
  LocalNetwork,
  CentralNetwork,
  CentralMember,
  LocalPeer,
  PausedNetwork,
  PausedMoon,
} from '@/types/zerotier';
import { LocalApi, isServiceNotRunningError } from '@/api/local';
import { CentralApi } from '@/api/central';
import { appStore } from './app';

interface ZeroTierState {
  localNetworks: LocalNetwork[];
  pausedNetworks: PausedNetwork[];
  peers: LocalPeer[];
  pausedMoons: PausedMoon[];
  centralNetworks: CentralNetwork[];
  centralMembers: Record<string, CentralMember[]>; // networkId -> members
  apiToken: string;
  loading: boolean;
  centralLoading: boolean;
  centralLoaded: boolean;
  centralError: string | null;
}

const initialState: ZeroTierState = {
  localNetworks: [],
  pausedNetworks: [],
  peers: [],
  pausedMoons: [],
  centralNetworks: [],
  centralMembers: {},
  apiToken: '',
  loading: false,
  centralLoading: false,
  centralLoaded: false,
  centralError: null,
};

function createZeroTierStore() {
  const { subscribe, set, update } = writable(initialState);
  let centralNetworksPromise: Promise<{ ok: boolean; networks: CentralNetwork[]; error: string | null }> | null = null;

  function markServiceStopped() {
    appStore.setServiceStatus(false);
    update(s => ({ ...s, localNetworks: [], peers: [] }));
  }

  return {
    subscribe,
    // Actions
    loadStatus: async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      if (!silent) appStore.setLoading(true);
      try {
        const status = await LocalApi.getStatus();
        // Check if status is empty or missing essential fields (indicating service stopped)
        if (!status || Object.keys(status).length === 0 || !status.address) {
          appStore.setServiceStatus(false);
          appStore.setNodeInfo("", "");
        } else {
          appStore.setNodeInfo(status.version, status.address);
          appStore.setServiceStatus(true);
        }
        return status;
      } catch (e) {
        console.error("Failed to load status", e);
        appStore.setError("Failed to load status");
        appStore.setServiceStatus(false);
        throw e;
      } finally {
        if (!silent) appStore.setLoading(false);
      }
    },

    loadLocalNetworks: async () => {
      update(s => ({ ...s, loading: true }));
      try {
        const [result, rawPaused] = await Promise.all([
          LocalApi.getNetworksResult(),
          LocalApi.getPausedNetworks(),
        ]);
        if (!result.running) {
          appStore.setServiceStatus(false);
          update(s => ({ ...s, localNetworks: [], pausedNetworks: rawPaused.filter((p) => p && p.id) }));
          return [];
        }
        appStore.setServiceStatus(true);
        const networks = result.networks;
        const activeIds = new Set(networks.map((n) => n.id));
        const pausedNetworks = rawPaused.filter((p) => p && p.id && !activeIds.has(p.id));
        if (pausedNetworks.length !== rawPaused.length) {
          LocalApi.savePausedNetworks(pausedNetworks).catch((err) =>
            console.error("Failed to sync paused networks", err),
          );
        }
        update(s => ({ ...s, localNetworks: networks, pausedNetworks }));
        return networks;
      } catch (e) {
        console.error(e);
        throw e;
      } finally {
        update(s => ({ ...s, loading: false }));
      }
    },

    pauseNetwork: async (network: LocalNetwork) => {
      try {
        await LocalApi.leaveNetwork(network.id);
      } catch (e) {
        if (isServiceNotRunningError(e)) markServiceStopped();
        throw e;
      }
      const currentPaused = await LocalApi.getPausedNetworks();
      const snapshot: PausedNetwork = {
        id: network.id,
        name: network.name || '',
        type: network.type || '',
        assignedAddresses: Array.isArray(network.assignedAddresses)
          ? network.assignedAddresses
          : [],
        allowManaged: network.allowManaged ?? true,
        allowGlobal: network.allowGlobal ?? false,
        allowDefault: network.allowDefault ?? false,
        allowDNS: network.allowDNS ?? false,
        pausedAt: Date.now(),
      };
      const nextPaused = [
        ...currentPaused.filter((p) => p.id !== network.id),
        snapshot,
      ];
      await LocalApi.savePausedNetworks(nextPaused);
      await zerotierStore.loadLocalNetworks();
    },

    resumeNetwork: async (paused: PausedNetwork) => {
      try {
        await LocalApi.joinNetwork(paused.id, {
          allowManaged: paused.allowManaged,
          allowGlobal: paused.allowGlobal,
          allowDefault: paused.allowDefault,
          allowDNS: paused.allowDNS,
        });
      } catch (e) {
        if (isServiceNotRunningError(e)) markServiceStopped();
        throw e;
      }
      const currentPaused = await LocalApi.getPausedNetworks();
      const nextPaused = currentPaused.filter((p) => p.id !== paused.id);
      if (nextPaused.length !== currentPaused.length) {
        await LocalApi.savePausedNetworks(nextPaused);
      }
      await zerotierStore.loadLocalNetworks();
    },

    deleteNetwork: async (networkId: string, isPaused: boolean) => {
      if (!isPaused) {
        try {
          await LocalApi.leaveNetwork(networkId);
        } catch (e) {
          if (isServiceNotRunningError(e)) markServiceStopped();
          throw e;
        }
      }
      const currentPaused = await LocalApi.getPausedNetworks();
      const nextPaused = currentPaused.filter((p) => p.id !== networkId);
      if (nextPaused.length !== currentPaused.length) {
        await LocalApi.savePausedNetworks(nextPaused);
      }
      await zerotierStore.loadLocalNetworks();
    },

    loadPeers: async () => {
      update(s => ({ ...s, loading: true }));
      try {
        const [result, rawPausedMoons] = await Promise.all([
          LocalApi.getPeersResult(),
          LocalApi.getPausedMoons(),
        ]);
        if (!result.running) {
          appStore.setServiceStatus(false);
          update(s => ({ ...s, peers: [], pausedMoons: rawPausedMoons.filter((m) => m && m.id) }));
          return [];
        }
        appStore.setServiceStatus(true);
        const peers = result.peers;
        const activeMoonIds = new Set(
          peers
            .filter((p) => p.role === 'MOON')
            .map((p) => (p.id || '').toLowerCase()),
        );
        const pausedMoons = rawPausedMoons.filter(
          (m) => m && m.id && !activeMoonIds.has(m.id.toLowerCase()),
        );
        if (pausedMoons.length !== rawPausedMoons.length) {
          LocalApi.savePausedMoons(pausedMoons).catch((err) =>
            console.error("Failed to sync paused moons", err),
          );
        }
        update(s => ({ ...s, peers, pausedMoons }));
        return peers;
      } catch (e) {
        console.error(e);
        throw e;
      } finally {
        update(s => ({ ...s, loading: false }));
      }
    },

    pauseMoon: async (moon: LocalPeer) => {
      const normalizedId = moon.id.toLowerCase();
      try {
        await LocalApi.leaveMoon(normalizedId);
      } catch (e) {
        if (isServiceNotRunningError(e)) markServiceStopped();
        throw e;
      }
      const currentPaused = await LocalApi.getPausedMoons();
      const snapshot: PausedMoon = {
        id: normalizedId,
        version: moon.version || '',
        pausedAt: Date.now(),
      };
      const nextPaused = [
        ...currentPaused.filter((m) => m.id.toLowerCase() !== normalizedId),
        snapshot,
      ];
      await LocalApi.savePausedMoons(nextPaused);
      await zerotierStore.loadPeers();
    },

    resumeMoon: async (paused: PausedMoon) => {
      const normalizedId = paused.id.toLowerCase();
      try {
        await LocalApi.joinMoon(normalizedId);
      } catch (e) {
        if (isServiceNotRunningError(e)) markServiceStopped();
        throw e;
      }
      const currentPaused = await LocalApi.getPausedMoons();
      const nextPaused = currentPaused.filter(
        (m) => m.id.toLowerCase() !== normalizedId,
      );
      if (nextPaused.length !== currentPaused.length) {
        await LocalApi.savePausedMoons(nextPaused);
      }
      await zerotierStore.loadPeers();
    },

    deleteMoon: async (moonId: string, isPaused: boolean) => {
      const normalizedId = moonId.toLowerCase();
      if (!isPaused) {
        try {
          await LocalApi.leaveMoon(normalizedId);
        } catch (e) {
          if (isServiceNotRunningError(e)) markServiceStopped();
          throw e;
        }
      }
      const currentPaused = await LocalApi.getPausedMoons();
      const nextPaused = currentPaused.filter(
        (m) => m.id.toLowerCase() !== normalizedId,
      );
      if (nextPaused.length !== currentPaused.length) {
        await LocalApi.savePausedMoons(nextPaused);
      }
      await zerotierStore.loadPeers();
    },

    loadCentralNetworks: async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;

      if (centralNetworksPromise) {
        if (!silent) appStore.setLoading(true);
        try {
          const res = await centralNetworksPromise;
          if (!silent && !res.ok && res.error) {
            throw new Error(res.error);
          }
          return res.networks;
        } finally {
          if (!silent) appStore.setLoading(false);
        }
      }

      update(s => ({ ...s, centralLoading: true, centralError: null }));
      if (!silent) appStore.setLoading(true);

      centralNetworksPromise = (async () => {
        try {
          let currentToken = '';
          update(s => {
            currentToken = s.apiToken;
            return s;
          });

          if (!currentToken) {
            currentToken = await CentralApi.getApiToken();
            if (currentToken) {
              update(s => ({ ...s, apiToken: currentToken }));
            }
          }

          if (!currentToken) {
            update(s => ({ ...s, centralNetworks: [], centralLoaded: false, centralError: null }));
            return { ok: true, networks: [], error: null };
          }

          const networks = await CentralApi.getNetworks();
          update(s => ({ ...s, centralNetworks: networks, centralLoaded: true, centralError: null }));
          return { ok: true, networks, error: null };
        } catch (e) {
          console.error("Failed to load central networks", e);
          const msg = e instanceof Error ? e.message : String(e);
          update(s => ({ ...s, centralError: msg }));
          return { ok: false, networks: [], error: msg };
        } finally {
          update(s => ({ ...s, centralLoading: false }));
          if (!silent) appStore.setLoading(false);
          centralNetworksPromise = null;
        }
      })();

      const res = await centralNetworksPromise;
      if (!silent && !res.ok && res.error) {
        throw new Error(res.error);
      }
      return res.networks;
    },

    setCentralMembers: (networkId: string, members: CentralMember[]) => {
      update(s => ({
        ...s,
        centralMembers: { ...s.centralMembers, [networkId]: members },
      }));
    },

    loadCentralMembers: async (networkId: string) => {
      appStore.setLoading(true);
      try {
        const members = await CentralApi.getMembers(networkId);
        update(s => ({
          ...s,
          centralMembers: { ...s.centralMembers, [networkId]: members }
        }));
      } catch (e) {
        console.error(e);
      } finally {
        appStore.setLoading(false);
      }
    },

    updateCentralMember: (networkId: string, memberId: string, changes: Partial<CentralMember>) => {
      update(s => ({
        ...s,
        centralMembers: {
          ...s.centralMembers,
          [networkId]: (s.centralMembers[networkId] || []).map(m =>
            m.nodeId === memberId ? { ...m, ...changes } : m
          )
        }
      }));
    },

    setApiToken: (token: string) =>
      update(s =>
        token
          ? { ...s, apiToken: token }
          : { ...s, apiToken: token, centralNetworks: [], centralLoaded: false, centralError: null },
      ),

    // Optimistic updates could be added here
    reset: () => set(initialState)
  };
}

export const zerotierStore = createZeroTierStore();
