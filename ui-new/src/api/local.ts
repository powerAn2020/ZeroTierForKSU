import { KsuApi } from './ksu';
import type { LocalNetwork, PausedMoon, PausedNetwork, ZeroTierStatus } from '@/types/zerotier';

const MODDIR = '/data/adb/modules/ZeroTierForKSU';

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export const SERVICE_NOT_RUNNING = 'SERVICE_NOT_RUNNING';

export function isServiceNotRunningError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e ?? '');
  return msg.includes(SERVICE_NOT_RUNNING);
}

export class LocalApi {

  static async getStatus(): Promise<ZeroTierStatus> {
    try {
      const res = await KsuApi.exec(`sh ${MODDIR}/api.sh local status`);
      return JSON.parse(res || "{}");
    } catch (e) {
      return {} as ZeroTierStatus;
    }
  }

  static async getPeersResult(): Promise<{ running: boolean; peers: any[] }> {
    const res = await KsuApi.exec(`sh ${MODDIR}/api.sh local peer list`);
    if (!res || !res.trim()) return { running: false, peers: [] };
    try {
      const peers = JSON.parse(res);
      if (!Array.isArray(peers)) return { running: false, peers: [] };

      // Map address to id and dedup
      const seen = new Set();
      const mappedPeers: any[] = [];

      for (const p of peers) {
        // API returns 'address' but UI expects 'id'
        const id = p.address || p.id;
        if (id && !seen.has(id)) {
          seen.add(id);

          // Deduplicate paths
          const uniquePaths: any[] = [];
          const seenPaths = new Set();
          if (Array.isArray(p.paths)) {
            for (const path of p.paths) {
              if (!seenPaths.has(path.address)) {
                seenPaths.add(path.address);
                uniquePaths.push(path);
              }
            }
          }

          mappedPeers.push({
            ...p,
            id: id,
            paths: uniquePaths
          });
        }
      }
      return { running: true, peers: mappedPeers };
    } catch (e) {
      console.error("Failed to parse local peers", e);
      return { running: false, peers: [] };
    }
  }

  static async getPeers(): Promise<any[]> {
    const result = await this.getPeersResult();
    return result.peers;
  }

  static async getNetworksResult(): Promise<{ running: boolean; networks: LocalNetwork[] }> {
    const res = await KsuApi.exec(`sh ${MODDIR}/api.sh local network list`);
    if (!res || !res.trim()) return { running: false, networks: [] };
    try {
      const networks = JSON.parse(res);
      if (!Array.isArray(networks)) return { running: false, networks: [] };
      return { running: true, networks };
    } catch (e) {
      console.error("Failed to parse local networks", e);
      return { running: false, networks: [] };
    }
  }

  static async getNetworks(): Promise<LocalNetwork[]> {
    const result = await this.getNetworksResult();
    return result.networks;
  }

  static async joinNetwork(networkId: string, config?: Partial<LocalNetwork>): Promise<any> {
    const defaultConfig = { allowManaged: true, allowGlobal: false, allowDefault: false, allowDNS: false };
    const finalConfig = { ...defaultConfig, ...config };
    const body = JSON.stringify(finalConfig);
    return KsuApi.exec(`sh ${MODDIR}/api.sh local network join ${networkId} '${body}'`);
  }

  static async leaveNetwork(networkId: string): Promise<any> {
    return KsuApi.exec(`sh ${MODDIR}/api.sh local network leave ${networkId}`);
  }

  static async joinMoon(moonId: string): Promise<any> {
    return KsuApi.orbit(moonId);
  }

  static async leaveMoon(moonId: string): Promise<any> {
    // Calling unorbit (deorbit)
    return KsuApi.unorbit(moonId);
  }

  static async updateNetwork(networkId: string, config: Partial<LocalNetwork>): Promise<any> {
    const body = JSON.stringify(config);
    // Re-joining with new config updates it
    return KsuApi.exec(`sh ${MODDIR}/api.sh local network join ${networkId} '${body}'`);
  }

  static async startService(): Promise<any> {
    return KsuApi.exec(`sh ${MODDIR}/api.sh local service start`);
  }

  static async stopService(): Promise<any> {
    return KsuApi.exec(`sh ${MODDIR}/api.sh local service stop`);
  }

  static async getPausedNetworks(): Promise<PausedNetwork[]> {
    try {
      const res = await KsuApi.exec(`sh ${MODDIR}/api.sh paused network get`);
      if (!res || !res.trim()) return [];
      const parsed = JSON.parse(res);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.error("Failed to parse paused networks", e);
      return [];
    }
  }

  static async savePausedNetworks(networks: PausedNetwork[]): Promise<void> {
    const payload = toBase64Utf8(JSON.stringify(networks));
    await KsuApi.exec(`sh ${MODDIR}/api.sh paused network set "${payload}"`);
  }

  static async getPausedMoons(): Promise<PausedMoon[]> {
    try {
      const res = await KsuApi.exec(`sh ${MODDIR}/api.sh paused moon get`);
      if (!res || !res.trim()) return [];
      const parsed = JSON.parse(res);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.error("Failed to parse paused moons", e);
      return [];
    }
  }

  static async savePausedMoons(moons: PausedMoon[]): Promise<void> {
    const payload = toBase64Utf8(JSON.stringify(moons));
    await KsuApi.exec(`sh ${MODDIR}/api.sh paused moon set "${payload}"`);
  }

}
