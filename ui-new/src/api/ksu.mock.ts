function fromBase64Utf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export class KsuApiMock {
  private static mockRunning = true;
  private static mockDns = "1.1.1.1,8.8.8.8";
  private static mockBranch: "main" | "dev" = "main";
  private static mockPausedNetworks: any[] = [];
  private static mockPausedMoons: any[] = [];
  private static mockCentralNetworks: any[] = [
    {
      id: "8056c2e21c000001",
      description: "Demo Central Network",
      config: {
        id: "8056c2e21c000001",
        name: "Mock Central Network 1",
        private: true,
        v4AssignMode: { zt: true },
        v6AssignMode: { zt: false, "6plane": false, rfc4193: false },
        mtu: 2800,
        multicastLimit: 32,
        dns: { domain: "", servers: [] },
        routes: [{ target: "10.0.0.0/24" }],
        enableBroadcast: true,
        ipAssignmentPools: [{ ipRangeStart: "10.0.0.1", ipRangeEnd: "10.0.0.254" }],
        rules: [],
        capabilities: [],
        tags: []
      },
      rulesSource: "drop\n\tnot ethertype ipv4\n\tand not ethertype arp\n\tand not ethertype ipv6\n;\n\naccept;\n",
      capabilitiesByName: {},
      tagsByName: {},
      status: "OK",
      type: "PRIVATE",
      allowManaged: true,
      allowGlobal: false,
      allowDefault: false,
      allowDNS: false,
      onlineMemberCount: 5,
      authorizedMemberCount: 10,
      totalMemberCount: 12
    }
  ];
  private static mockCentralMembers: any[] = [
    {
      nodeId: "a1b2c3d4e5",
      networkId: "8056c2e21c000001",
      online: true,
      lastOnline: 1690000000000,
      physicalAddress: "1.2.3.4",
      clientVersion: "1.10.6",
      name: "My Phone",
      description: "Pixel 7 Pro",
      config: {
        authorized: true,
        activeBridge: false,
        ipAssignments: ["10.0.0.1"],
        capabilities: [],
        tags: []
      }
    },
    {
      nodeId: "deadbeef00",
      networkId: "8056c2e21c000001",
      online: false,
      lastOnline: 1680000000000,
      physicalAddress: "5.6.7.8",
      clientVersion: "1.10.5",
      name: "Laptop",
      description: "MacBook Pro",
      config: {
        authorized: true,
        activeBridge: false,
        ipAssignments: ["10.0.0.2"],
        capabilities: [],
        tags: []
      }
    },
    {
      nodeId: "cafebabe11",
      networkId: "8056c2e21c000001",
      online: true,
      lastOnline: 1690010000000,
      physicalAddress: "9.10.11.12",
      clientVersion: "1.10.6",
      name: "Unauthorized Node",
      description: "Pending approval",
      config: {
        authorized: false,
        activeBridge: false,
        ipAssignments: [],
        capabilities: [],
        tags: []
      }
    }
  ];
  private static mockLocalNetworks: any[] = [
    {
      id: "8056c2e21c000001",
      name: "Mock Network 1",
      mac: "00:11:22:33:44:55",
      status: "OK",
      type: "PRIVATE",
      allowManaged: true,
      allowGlobal: false,
      allowDefault: false,
      allowDNS: false,
      portDeviceName: "zt0",
      assignedAddresses: ["10.147.17.1/24"]
    },
    {
      id: "8056c2e21c000002",
      name: "Mock Network 2",
      mac: "00:11:22:33:44:66",
      status: "ACCESS_DENIED",
      type: "PUBLIC",
      allowManaged: true,
      allowGlobal: false,
      allowDefault: false,
      allowDNS: false,
      portDeviceName: "zt1",
      assignedAddresses: []
    }
  ];
  private static mockMoons: Array<{
    address: string;
    version: string;
    role: "MOON";
    latency: number;
    paths: Array<{
      address: string;
      lastSendOffset: number;
      lastReceiveOffset: number;
      active: boolean;
      preferred: boolean;
    }>;
  }> = [
    {
      address: "moon000003",
      version: "1.10.6",
      role: "MOON",
      latency: 10,
      paths: [
        { address: "9.9.9.9/9993", lastSendOffset: 15000, lastReceiveOffset: 12000, active: true, preferred: true },
        { address: "2400:2400:2400:2400:2400:2400:2400:2400/9993", lastSendOffset: 200000, lastReceiveOffset: 180000, active: true, preferred: false }
      ]
    }
  ];

  static async getModuleInfo(): Promise<any> {
    return {
      versionOfModule: "1.0.0 (Mock)",
      versionCode: 100,
      author: "Mock Author",
      description: "Mock Description"
    };
  }

  static async spawn(cmd: string, args: string[]): Promise<any> {
    console.log(`[Mock] >>> Spawning: ${cmd} ${args.join(' ')}`);
    return {
      on: (event: string, callback: (data: any) => void) => {
        if (event === 'exit') setTimeout(() => callback(0), 100);
      },
      stdin: { write: () => { } },
      stdout: { on: () => { } },
      stderr: { on: () => { } },
      kill: () => { }
    };
  }

  static async exec(cmd: string): Promise<string> {
    // Mock responses for development without KSU
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (cmd.includes('zerotier.sh status')) {
          resolve(JSON.stringify({
            enable: KsuApiMock.mockRunning ? "1234" : "",
            branch: KsuApiMock.mockBranch,
            firewall: true,
            autoStart: true,
            apiToken: "mock_api_token_12345",
            dns: KsuApiMock.mockDns,
            uninstallKeep: false,
            routerRuleNew: 1,
            cliStatus: KsuApiMock.mockRunning ? "200 info a1b2c3d4e5 1.10.6 ONLINE" : ""
          }));
        } else if (cmd.includes('zerotier.sh switch')) {
          const match = cmd.match(/zerotier\.sh switch\s+(main|dev)/);
          if (match) {
            KsuApiMock.mockBranch = match[1] as "main" | "dev";
          }
          resolve("Switched channel");
        } else if (cmd.includes('api.sh local firewall')) {
          resolve("Firewall updated");
        } else if (cmd.includes('api.sh apiToken update')) {
          resolve("Token updated");
        } else if (cmd.includes('api.sh dns update')) {
          const match = cmd.match(/api\.sh dns update\s+"(.*)"/);
          KsuApiMock.mockDns = match ? match[1] : "";
          resolve("DNS updated");
        } else if (cmd.includes('rm ') && cmd.includes('/MANUAL')) {
          resolve("Auto start updated");
        } else if (cmd.includes('touch ') && cmd.includes('/MANUAL')) {
          resolve("Auto start updated");
        } else if (cmd.includes('rm ') && cmd.includes('/KEEP_ON_UNINSTALL')) {
          resolve("Keep data updated");
        } else if (cmd.includes('touch ') && cmd.includes('/KEEP_ON_UNINSTALL')) {
          resolve("Keep data updated");
        } else if (cmd.includes('api.sh paused network get')) {
          resolve(JSON.stringify(KsuApiMock.mockPausedNetworks));
        } else if (cmd.includes('api.sh paused network set')) {
          const match = cmd.match(/api\.sh paused network set\s+"([^"]+)"/);
          if (match) {
            KsuApiMock.mockPausedNetworks = JSON.parse(fromBase64Utf8(match[1]));
          }
          resolve("done");
        } else if (cmd.includes('api.sh paused moon get')) {
          resolve(JSON.stringify(KsuApiMock.mockPausedMoons));
        } else if (cmd.includes('api.sh paused moon set')) {
          const match = cmd.match(/api\.sh paused moon set\s+"([^"]+)"/);
          if (match) {
            KsuApiMock.mockPausedMoons = JSON.parse(fromBase64Utf8(match[1]));
          }
          resolve("done");
        } else if (cmd.includes('api.sh local network join')) {
          if (!KsuApiMock.mockRunning) {
            reject(new Error("SERVICE_NOT_RUNNING"));
            return;
          }
          const match = cmd.match(/api\.sh local network join\s+(\S+)\s+'([^']*)'/);
          const netId = match ? match[1] : "";
          const config = match && match[2] ? JSON.parse(match[2]) : {};
          if (netId) {
            const idx = KsuApiMock.mockLocalNetworks.findIndex((n) => n.id === netId);
            if (idx >= 0) {
              KsuApiMock.mockLocalNetworks[idx] = { ...KsuApiMock.mockLocalNetworks[idx], ...config };
            } else {
              const paused = KsuApiMock.mockPausedNetworks.find((n) => n.id === netId);
              KsuApiMock.mockLocalNetworks = [
                ...KsuApiMock.mockLocalNetworks,
                {
                  id: netId,
                  name: paused?.name || `Network ${netId.slice(0, 6)}`,
                  mac: "00:11:22:33:44:77",
                  status: "OK",
                  type: paused?.type || "PRIVATE",
                  allowManaged: config.allowManaged ?? true,
                  allowGlobal: config.allowGlobal ?? false,
                  allowDefault: config.allowDefault ?? false,
                  allowDNS: config.allowDNS ?? false,
                  portDeviceName: "zt2",
                  assignedAddresses: paused?.assignedAddresses || ["10.147.17.99/24"]
                }
              ];
            }
          }
          resolve("{}");
        } else if (cmd.includes('api.sh local network leave')) {
          if (!KsuApiMock.mockRunning) {
            reject(new Error("SERVICE_NOT_RUNNING"));
            return;
          }
          const match = cmd.match(/api\.sh local network leave\s+(\S+)/);
          const netId = match ? match[1] : "";
          if (netId) {
            KsuApiMock.mockLocalNetworks = KsuApiMock.mockLocalNetworks.filter((n) => n.id !== netId);
          }
          resolve("{}");
        } else if (cmd.includes('api.sh local moon orbit')) {
          if (!KsuApiMock.mockRunning) {
            reject(new Error("SERVICE_NOT_RUNNING"));
            return;
          }
          const match = cmd.match(/api\.sh local moon orbit\s+(\S+)/);
          const moonId = match ? match[1].toLowerCase() : "";
          if (moonId && !KsuApiMock.mockMoons.some((m) => m.address === moonId)) {
            KsuApiMock.mockMoons = [
              ...KsuApiMock.mockMoons,
              {
                address: moonId,
                version: "1.16.2",
                role: "MOON",
                latency: 18,
                paths: [
                  { address: "10.0.0.88/9993", lastSendOffset: 3000, lastReceiveOffset: 2000, active: true, preferred: true }
                ]
              }
            ];
          }
          resolve("Moon orbited");
        } else if (cmd.includes('api.sh local moon deorbit')) {
          if (!KsuApiMock.mockRunning) {
            reject(new Error("SERVICE_NOT_RUNNING"));
            return;
          }
          const match = cmd.match(/api\.sh local moon deorbit\s+(\S+)/);
          const moonId = match ? match[1].toLowerCase() : "";
          if (moonId) {
            KsuApiMock.mockMoons = KsuApiMock.mockMoons.filter((m) => m.address !== moonId);
          }
          resolve("Moon deorbited");
        } else if (cmd.includes('api.sh local service start') || cmd.includes('zerotier-one -d')) {
          // Start service
          KsuApiMock.mockRunning = true;
          resolve("Service started");
        } else if (cmd.includes('api.sh local service stop') || cmd.includes('kill')) {
          // Stop service
          KsuApiMock.mockRunning = false;
          resolve("Service stopped");
        } else if (cmd.includes('touch ') && cmd.includes('/state/rule_new')) {
          resolve("Custom routing enabled");
        } else if (cmd.includes('rm ') && cmd.includes('/state/rule_new')) {
          resolve("Custom routing disabled");
        } else if (cmd.includes('status')) {
          // api.sh status / local status
          if (!KsuApiMock.mockRunning) {
            // Return empty or offline if service is stopped
            resolve(JSON.stringify({ online: false }));
          } else {
            resolve(JSON.stringify({
              "address": "a1b2c3d4e5",
              "clock": 1690000000000,
              "config": {
                "settings": {
                  "primaryPort": 9993
                }
              },
              "online": true,
              "planetWorldId": 1234567890,
              "planetWorldTimestamp": 1690000000000,
              "publicIdentity": "a1b2c3d4e5:0:mock_public_key",
              "tcpFallbackActive": false,
              "version": "1.10.6",
              "versionBuild": 0,
              "versionMajor": 1,
              "versionMinor": 10,
              "versionRev": 6
            }));
          }
        } else if (cmd.includes('central network modify')) {
          const match = cmd.match(/central network modify\s+(\S+)\s+'([\s\S]*)'$/);
          const netId = match ? match[1] : "";
          const body = match && match[2] ? JSON.parse(match[2].replace(/'\\''/g, "'")) : {};
          const idx = KsuApiMock.mockCentralNetworks.findIndex((n) => n.id === netId);
          if (idx >= 0) {
            const cur = KsuApiMock.mockCentralNetworks[idx];
            KsuApiMock.mockCentralNetworks[idx] = {
              ...cur,
              description: body.description ?? cur.description,
              rulesSource: body.rulesSource ?? cur.rulesSource,
              capabilitiesByName: body.capabilitiesByName ?? cur.capabilitiesByName,
              tagsByName: body.tagsByName ?? cur.tagsByName,
              config: { ...cur.config, ...(body.config || {}) }
            };
            resolve(JSON.stringify(KsuApiMock.mockCentralNetworks[idx]));
          } else {
            resolve("{}");
          }
        } else if (cmd.includes('central member modify')) {
          const match = cmd.match(/central member modify\s+(\S+)\s+(\S+)\s+'([\s\S]*)'$/);
          const memberId = match ? match[2] : "";
          const body = match && match[3] ? JSON.parse(match[3].replace(/'\\''/g, "'")) : {};
          const idx = KsuApiMock.mockCentralMembers.findIndex((m) => m.nodeId === memberId);
          if (idx >= 0) {
            const cur = KsuApiMock.mockCentralMembers[idx];
            KsuApiMock.mockCentralMembers[idx] = {
              ...cur,
              name: body.name ?? cur.name,
              description: body.description ?? cur.description,
              config: { ...cur.config, ...(body.config || {}) }
            };
            resolve(JSON.stringify(KsuApiMock.mockCentralMembers[idx]));
          } else {
            resolve("{}");
          }
        } else if (cmd.includes('network list')) {
          if (!cmd.includes('central') && !KsuApiMock.mockRunning) {
            resolve("{}");
            return;
          }
          if (cmd.includes('central')) {
            const idMatch = cmd.match(/central network list\s+(\S+)/);
            if (idMatch) {
              const found = KsuApiMock.mockCentralNetworks.find((n) => n.id === idMatch[1]);
              resolve(JSON.stringify(found || KsuApiMock.mockCentralNetworks[0] || {}));
            } else {
              resolve(JSON.stringify(KsuApiMock.mockCentralNetworks));
            }
          } else {
            // local network list mock
            resolve(JSON.stringify(KsuApiMock.mockLocalNetworks));
          }
        } else if (cmd.includes('member list')) {
          resolve(JSON.stringify(KsuApiMock.mockCentralMembers));
        } else if (cmd.includes('peer list')) {
          if (!KsuApiMock.mockRunning) {
            resolve("{}");
            return;
          }
          const now = Date.now();
          resolve(JSON.stringify([
            {
              "address": "cafe000001",
              "version": "1.10.6",
              "role": "PLANET",
              "latency": 25,
              "paths": [
                { "address": "1.2.3.4/9993", "lastSend": now - 6000, "lastReceive": now - 5000, "active": true, "preferred": true },
                { "address": "1.2.3.4/9993", "lastSend": now - 7000, "lastReceive": now - 6000, "active": true, "preferred": true }
              ]
            },
            {
              "address": "babe000002",
              "version": "1.10.5",
              "role": "LEAF",
              "latency": 150,
              "paths": [
                { "address": "5.6.7.8/9993", "lastSend": now - 45000, "lastReceive": now - 40000, "active": true, "preferred": false }
              ]
            },
            ...KsuApiMock.mockMoons.map((m) => ({
              address: m.address,
              version: m.version,
              role: m.role,
              latency: m.latency,
              paths: m.paths.map((p) => ({
                address: p.address,
                lastSend: now - p.lastSendOffset,
                lastReceive: now - p.lastReceiveOffset,
                active: p.active,
                preferred: p.preferred
              }))
            }))
          ]));
        } else if (cmd.includes('apiToken show')) {
          resolve('mock_api_token_12345');
        }
        else {
          console.warn(`[Mock] Unhandled command: ${cmd}`);
          resolve('');
        }
      }, 500);
    });
  }
}
