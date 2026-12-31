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
  private static mockMoonGuardServers: any[] = [
    {
      id: "mg_demo_1",
      name: "HK Moon Guard",
      moonId: "moon000003",
      baseUrl: "https://203.0.113.10:8443",
      secret: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      allowInsecureTls: false,
      createdAt: 1798680000000
    }
  ];
  private static mockMoonGuardState: any = {
    hostname: "moon-hk-01",
    nft_table: "inet zt_moon_guard",
    moon_port: 9993,
    ban: { enabled: true, duration_hours: 24, active_peer_window_sec: 300 },
    traffic_policy: { rate_mb_per_sec_threshold: 5.0, hourly_mb_threshold: 1024 },
    traffic_stats: {
      total_in_bytes: 157286400,
      total_out_bytes: 262144000,
      total_in_mb: 150.0,
      total_out_mb: 250.0,
      last_rate_mb_per_sec: 0.42,
      hourly_mb: 186.5
    },
    channels: {
      wecom_bot: { configured: false },
      wecom_aibot: {
        configured: true,
        connected: true,
        chatid: "admin_demo",
        chat_type: 1,
        admin_users: ["admin_demo"]
      }
    },
    online_peers: [
      {
        address: "778cde7190",
        role: "PLANET",
        allowed: true,
        note: "",
        latency_ms: 42,
        version: "-",
        last_rx_ago_sec: 8,
        paths: ["103.195.103.66/9993"]
      },
      {
        address: "a1b2c3d4e5",
        role: "LEAF",
        allowed: true,
        note: "My Phone",
        latency_ms: 28,
        version: "1.14.2",
        last_rx_ago_sec: 12,
        paths: ["198.51.100.12/9993"]
      },
      {
        address: "deadbeef99",
        role: "LEAF",
        allowed: false,
        note: "",
        latency_ms: 95,
        version: "1.14.1",
        last_rx_ago_sec: 5,
        paths: [
          "203.0.113.99/41234",
          "2001:db8:85a3:0000:0000:8a2e:0370:7334/41234"
        ]
      }
    ],
    whitelist: [
      { node_id: "0123456789", note: "Controller", online: false },
      { node_id: "a1b2c3d4e5", note: "My Phone", online: true }
    ],
    banned_ips: [
      {
        ip: "203.0.113.99",
        node_id: "deadbeef99",
        banned_at: 1798679000,
        expires_at: 1798765400,
        remaining_sec: 84210
      },
      {
        ip: "2001:db8:85a3:0000:0000:8a2e:0370:7334",
        node_id: "deadbeef99",
        banned_at: 1798679500,
        expires_at: 1798765900,
        remaining_sec: 84710
      }
    ],
    logs: [
      "[2026-12-31 17:01:00] 巡检完成: 在线 3 个节点, 白名单 2, 封禁 IP 2",
      "[2026-12-31 17:00:00] 检测到陌生节点 deadbeef99 (203.0.113.99)，已加入 nftables 封禁集合 (24h)",
      "[2026-12-31 16:59:00] 当前速率 0.42 MB/s, 近 1 小时累计 186.5 MB"
    ]
  };

  private static handleMoonGuardCommand(cmd: string): string {
    if (cmd.includes('moon-guard config get')) {
      return JSON.stringify(KsuApiMock.mockMoonGuardServers);
    }
    if (cmd.includes('moon-guard config set')) {
      const m = cmd.match(/moon-guard config set\s+"?([A-Za-z0-9+/=]+)"?/);
      if (m) {
        KsuApiMock.mockMoonGuardServers = JSON.parse(fromBase64Utf8(m[1]));
      }
      return "done";
    }
    const reqMatch = cmd.match(
      /moon-guard request\s+(GET|POST|PUT|DELETE)\s+"?([A-Za-z0-9+/=]+)"?\s+"?(\d+)"?\s+"?([A-Za-z0-9_.-]+)"?\s+"?([0-9a-fA-F]+)"?\s+"?([01])"?(?:\s+"?([A-Za-z0-9+/=]+)"?)?/,
    );
    if (!reqMatch) {
      return `${JSON.stringify({ ok: false, error: "bad_request" })}\n__HTTP_STATUS__:400`;
    }
    const [, method, urlB64, , , , , bodyB64] = reqMatch;
    const urlStr = fromBase64Utf8(urlB64);
    const parsed = new URL(urlStr);
    const path = parsed.pathname;
    const body = bodyB64 ? JSON.parse(fromBase64Utf8(bodyB64)) : undefined;
    const st = KsuApiMock.mockMoonGuardState;

    if (parsed.hostname.includes('fail-auth')) {
      return `${JSON.stringify({ error: "unauthorized" })}\n__HTTP_STATUS__:401`;
    }

    const ok = (data: unknown) => `${JSON.stringify(data)}\n__HTTP_STATUS__:200`;
    const err = (code: number, msg: string) => `${JSON.stringify({ ok: false, error: msg })}\n__HTTP_STATUS__:${code}`;

    const nowSec = Math.floor(Date.now() / 1000);
    if (method === 'GET' && path === '/api/v1/health') {
      return ok({ ok: true, service: 'zt-moon-api', timestamp: nowSec });
    }
    if (method === 'GET' && path === '/api/v1/status') {
      return ok({
        timestamp: nowSec,
        time_str: new Date().toISOString().replace('T', ' ').slice(0, 19),
        hostname: st.hostname,
        nft_table: st.nft_table,
        moon_port: st.moon_port,
        ban: st.ban,
        traffic_policy: st.traffic_policy,
        traffic_stats: st.traffic_stats,
        channels: st.channels,
        http_api: { enabled: true, host: "0.0.0.0", port: 8443, secret_configured: true },
        online_peers: st.online_peers,
        whitelist: st.whitelist,
        banned_ips: st.banned_ips,
      });
    }
    if (method === 'GET' && path === '/api/v1/whitelist') {
      return ok({ ok: true, whitelist: st.whitelist });
    }
    if (method === 'POST' && path === '/api/v1/whitelist') {
      const nodeId = String(body?.node_id || '').toLowerCase();
      const note = String(body?.note || '');
      if (!/^[0-9a-f]{10}$/.test(nodeId)) return err(400, 'invalid node_id');
      const existing = st.whitelist.find((w: any) => w.node_id === nodeId);
      const isOnline = st.online_peers.some((p: any) => p.address === nodeId);
      if (existing) {
        existing.note = note;
        existing.online = isOnline;
      } else {
        st.whitelist.push({ node_id: nodeId, note, online: isOnline });
      }
      st.online_peers = st.online_peers.map((p: any) =>
        p.address === nodeId ? { ...p, allowed: true, note } : p,
      );
      st.banned_ips = st.banned_ips.filter((b: any) => b.node_id !== nodeId);
      st.logs.unshift(`[${new Date().toISOString().slice(11, 19)}] 白名单已添加 ${nodeId} ${note ? `(${note})` : ''}`);
      return ok({ ok: true, message: 'added', node_id: nodeId });
    }
    if (method === 'DELETE' && path.startsWith('/api/v1/whitelist/')) {
      const nodeId = decodeURIComponent(path.slice('/api/v1/whitelist/'.length)).toLowerCase();
      st.whitelist = st.whitelist.filter((w: any) => w.node_id !== nodeId);
      st.online_peers = st.online_peers.map((p: any) =>
        p.address === nodeId && p.role === 'LEAF' ? { ...p, allowed: false, note: '' } : p,
      );
      st.logs.unshift(`[${new Date().toISOString().slice(11, 19)}] 白名单已移除 ${nodeId}`);
      return ok({ ok: true, message: 'removed' });
    }
    if (method === 'GET' && path === '/api/v1/banned') {
      return ok({ ok: true, banned_ips: st.banned_ips });
    }
    if (method === 'DELETE' && path.startsWith('/api/v1/banned/')) {
      const ip = decodeURIComponent(path.slice('/api/v1/banned/'.length));
      st.banned_ips = st.banned_ips.filter((b: any) => b.ip !== ip);
      st.logs.unshift(`[${new Date().toISOString().slice(11, 19)}] 已解封 IP ${ip}`);
      return ok({ ok: true, message: 'unbanned' });
    }
    if (method === 'POST' && path === '/api/v1/banned/clear') {
      st.banned_ips = [];
      st.logs.unshift(`[${new Date().toISOString().slice(11, 19)}] 已清空全部封禁 IP`);
      return ok({ ok: true, message: 'cleared' });
    }
    if (method === 'GET' && path === '/api/v1/logs') {
      const lines = Number(parsed.searchParams.get('lines') || '15');
      return ok({ ok: true, lines: st.logs.slice(0, Math.max(1, Math.min(100, lines))) });
    }
    if (method === 'GET' && path === '/api/v1/config/policy') {
      return ok({
        ok: true,
        moon_port: st.moon_port,
        ban: { enabled: st.ban.enabled, duration_hours: st.ban.duration_hours },
        traffic: st.traffic_policy,
      });
    }
    if (method === 'PUT' && path === '/api/v1/policy/ban') {
      if (typeof body?.enabled === 'boolean') st.ban.enabled = body.enabled;
      if (typeof body?.duration_hours === 'number' && body.duration_hours > 0) {
        st.ban.duration_hours = body.duration_hours;
      }
      st.logs.unshift(`[${new Date().toISOString().slice(11, 19)}] 封禁策略已更新: enabled=${st.ban.enabled}, duration=${st.ban.duration_hours}h`);
      return ok({ ok: true, message: 'updated' });
    }
    if (method === 'PUT' && path === '/api/v1/policy/threshold') {
      if (typeof body?.rate_mb_per_sec === 'number' && body.rate_mb_per_sec > 0) {
        st.traffic_policy.rate_mb_per_sec_threshold = body.rate_mb_per_sec;
      }
      if (typeof body?.hourly_mb === 'number' && body.hourly_mb > 0) {
        st.traffic_policy.hourly_mb_threshold = body.hourly_mb;
      }
      st.logs.unshift(`[${new Date().toISOString().slice(11, 19)}] 流量阈值已更新: ${st.traffic_policy.rate_mb_per_sec_threshold} MB/s, ${st.traffic_policy.hourly_mb_threshold} MB/h`);
      return ok({ ok: true, message: 'updated' });
    }
    if (method === 'POST' && path === '/api/v1/actions/check') {
      st.logs.unshift(`[${new Date().toISOString().slice(11, 19)}] 手动巡检完成`);
      return ok({ ok: true, message: 'checked' });
    }
    if (method === 'POST' && path === '/api/v1/actions/test-notify') {
      const mode = body?.mode === 'card' ? 'card' : 'notify';
      st.logs.unshift(`[${new Date().toISOString().slice(11, 19)}] 已发送测试推送 (${mode})`);
      return ok({ ok: true, message: `sent:${mode}` });
    }
    return err(404, 'not_found');
  }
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
        if (cmd.includes('api.sh moon-guard')) {
          try {
            resolve(KsuApiMock.handleMoonGuardCommand(cmd));
          } catch (e: any) {
            reject(e instanceof Error ? e : new Error(String(e)));
          }
          return;
        }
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
