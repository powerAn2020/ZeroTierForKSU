import { writable } from 'svelte/store';
import type {
  LocalNetwork,
  CentralNetwork,
  CentralMember,
  LocalPeer,
  PausedNetwork,
  PausedMoon,
} from '@/types/zerotier';
import { LocalApi } from '@/api/local';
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
};

function createZeroTierStore() {
  const { subscribe, set, update } = writable(initialState);

  return {
    subscribe,
    // Actions
    loadStatus: async () => {
      appStore.setLoading(true);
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
        appStore.setLoading(false);
      }
    },

    loadLocalNetworks: async () => {
      update(s => ({ ...s, loading: true }));
      try {
        const [networks, rawPaused] = await Promise.all([
          LocalApi.getNetworks(),
          LocalApi.getPausedNetworks(),
        ]);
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
      await LocalApi.leaveNetwork(network.id);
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
      await LocalApi.joinNetwork(paused.id, {
        allowManaged: paused.allowManaged,
        allowGlobal: paused.allowGlobal,
        allowDefault: paused.allowDefault,
        allowDNS: paused.allowDNS,
      });
      const currentPaused = await LocalApi.getPausedNetworks();
      const nextPaused = currentPaused.filter((p) => p.id !== paused.id);
      if (nextPaused.length !== currentPaused.length) {
        await LocalApi.savePausedNetworks(nextPaused);
      }
      await zerotierStore.loadLocalNetworks();
    },

    deleteNetwork: async (networkId: string, isPaused: boolean) => {
      if (!isPaused) {
        await LocalApi.leaveNetwork(networkId);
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
        const [peers, rawPausedMoons] = await Promise.all([
          LocalApi.getPeers(),
          LocalApi.getPausedMoons(),
        ]);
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
      await LocalApi.leaveMoon(normalizedId);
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
      await LocalApi.joinMoon(normalizedId);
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
        await LocalApi.leaveMoon(normalizedId);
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

    loadCentralNetworks: async () => {
      appStore.setLoading(true);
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
          update(s => ({ ...s, centralNetworks: [] }));
          return [];
        }

        const networks = await CentralApi.getNetworks();
        update(s => ({ ...s, centralNetworks: networks }));
        return networks;
      } catch (e) {
        console.error("Failed to load central networks", e);
        return [];
      } finally {
        appStore.setLoading(false);
      }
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

    setApiToken: (token: string) => update(s => ({ ...s, apiToken: token })),

    // Optimistic updates could be added here
    reset: () => set(initialState)
  };
}

export const zerotierStore = createZeroTierStore();
