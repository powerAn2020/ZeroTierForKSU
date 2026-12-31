export interface ZeroTierStatus {
  address: string;
  clock: number;
  config: {
    settings: {
      primaryPort: number;
      [key: string]: any;
    };
  };
  online: boolean;
  planetWorldId: number;
  planetWorldTimestamp: number;
  publicIdentity: string;
  tcpFallbackActive: boolean;
  version: string;
  versionBuild: number;
  versionMajor: number;
  versionMinor: number;
  versionRev: number;
}

export interface LocalNetwork {
  id: string;
  name: string;
  mac: string;
  status: "OK" | "ACCESS_DENIED" | "NOT_FOUND" | "PORT_ERROR" | "CLIENT_TOO_OLD" | "REQUESTING_CONFIGURATION" | "AUTHENTICATION_REQUIRED";
  type: string;
  allowManaged: boolean;
  allowGlobal: boolean;
  allowDefault: boolean;
  allowDNS: boolean;
  portDeviceName: string;
  assignedAddresses: string[];
  // Add enable for UI logic (toggle)
  enable?: string;
}

export interface LocalPeer {
  id: string;
  version: string;
  role: "LEAF" | "PLANET" | "MOON";
  latency: number;
  paths: {
    address: string;
    lastSend: number;
    lastReceive: number;
    active: boolean;
    preferred: boolean;
  }[];
}

export interface PausedNetwork {
  id: string;
  name: string;
  type: string;
  assignedAddresses: string[];
  allowManaged: boolean;
  allowGlobal: boolean;
  allowDefault: boolean;
  allowDNS: boolean;
  pausedAt?: number;
}

export interface PausedMoon {
  id: string;
  version?: string;
  pausedAt?: number;
}


export interface CentralNetwork {
  id: string;
  clock: number;
  config: {
    id: string;
    creationTime: number;
    capabilities: { id: number; default?: boolean; rules?: any[] }[];
    enableBroadcast: boolean;
    ipAssignmentPools: { ipRangeStart: string; ipRangeEnd: string }[];
    mtu: number;
    multicastLimit: number;
    name: string;
    private: boolean;
    remoteTraceLevel: number;
    remoteTraceTarget: any;
    routes: { target: string; via?: string }[];
    rules: any[];
    tags: { id: number; default: number | null }[];
    v4AssignMode: { zt: boolean };
    v6AssignMode: { zt: boolean; "6plane": boolean; rfc4193: boolean };
    dns: { domain: string; servers: string[] };
    ssoConfig: any;
  };
  description: string;
  rulesSource: string;
  permissions: { [key: string]: any };
  ownerId: string;
  onlineMemberCount: number;
  authorizedMemberCount: number;
  totalMemberCount: number;
  capabilitiesByName: { [key: string]: number };
  tagsByName: {
    [key: string]: {
      id: number;
      default: number | null;
      enums: Record<string, number>;
      flags: Record<string, number>;
    };
  };
}

export interface CentralMember {
  networkId: string;
  nodeId: string;
  controllerId: string;
  hidden: boolean;
  name: string;
  description: string;
  config: {
    activeBridge: boolean;
    address: string;
    authorized: boolean;
    capabilities: number[];
    creationTime: number;
    id: string;
    identity: string;
    ipAssignments: string[];
    lastAuthorizedTime: number;
    lastDeauthorizedTime: number;
    noAutoAssignIps: boolean;
    remoteTraceLevel: number;
    remoteTraceTarget: any;
    revision: number;
    tags: [number, number][];
    vMajor: number;
    vMinor: number;
    vRev: number;
    vProto: number;
  };
  lastOnline: number;
  physicalAddress: string;
  clientVersion: string;
  protocolVersion: number;
  supportsRulesEngine: boolean;
}

export interface MoonGuardServer {
  id: string;
  name: string;
  moonId?: string;
  baseUrl: string;
  secret: string;
  allowInsecureTls: boolean;
  createdAt?: number;
}

export interface MoonGuardOnlinePeer {
  address: string;
  role: "LEAF" | "PLANET" | "MOON" | string;
  allowed: boolean;
  note: string;
  latency_ms: number;
  version: string;
  last_rx_ago_sec: number | null;
  paths: string[];
}

export interface MoonGuardWhitelistItem {
  node_id: string;
  note: string;
  online: boolean;
}

export interface MoonGuardBannedIp {
  ip: string;
  node_id: string;
  banned_at: number;
  expires_at: number;
  remaining_sec: number;
}

export interface MoonGuardStatus {
  timestamp: number;
  time_str: string;
  hostname: string;
  nft_table: string;
  moon_port: number;
  ban: {
    enabled: boolean;
    duration_hours: number;
    active_peer_window_sec: number;
  };
  traffic_policy: {
    rate_mb_per_sec_threshold: number;
    hourly_mb_threshold: number;
  };
  traffic_stats: {
    total_in_bytes: number;
    total_out_bytes: number;
    total_in_mb: number;
    total_out_mb: number;
    last_rate_mb_per_sec: number;
    hourly_mb: number;
  };
  channels: {
    wecom_bot: { configured: boolean };
    wecom_aibot: {
      configured: boolean;
      connected?: boolean;
      chatid?: string;
      chat_type?: number;
      admin_users?: string[];
    };
  };
  http_api: {
    enabled: boolean;
    host: string;
    port: number;
    secret_configured: boolean;
  };
  online_peers: MoonGuardOnlinePeer[];
  whitelist: MoonGuardWhitelistItem[];
  banned_ips: MoonGuardBannedIp[];
}

export interface MoonGuardPolicy {
  ok: boolean;
  moon_port: number;
  ban: {
    enabled: boolean;
    duration_hours: number;
  };
  traffic: {
    rate_mb_per_sec_threshold: number;
    hourly_mb_threshold: number;
  };
}

export interface MoonGuardHealth {
  ok: boolean;
  service: string;
  timestamp: number;
}

export interface MoonGuardLogs {
  ok: boolean;
  lines: string[];
}
