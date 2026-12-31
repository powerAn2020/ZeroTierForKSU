import {
  compile,
  type CompiledCapability,
  type CompiledTagDefinition,
} from './zerotierRuleCompiler';
import type { CentralNetwork } from '@/types/zerotier';

export const DEFAULT_FLOW_RULES = `# This is a default rule set that allows IPv4 and IPv6 traffic.
# You can edit as needed. If your rule set gets large we recommend
# cutting and pasting it somewhere to keep a backup.

# Drop all Ethernet frame types that are not IPv4, ARP, or IPv6
drop
\tnot ethertype ipv4
\tand not ethertype arp
\tand not ethertype ipv6
;

# You can insert other drop, tee, etc. rules here. This rule
# set ends with a blanket accept, making it permissive by
# default.

accept;
`;

export interface FlowRuleTemplate {
  id: 'default' | 'ipv4Only' | 'hubAndSpoke' | 'deptAndSsh';
  labelKey: string;
  descKey: string;
  source: string;
}

export const FLOW_RULE_TEMPLATES: FlowRuleTemplate[] = [
  {
    id: 'default',
    labelKey: 'centralSettings.flowRules.templates.default',
    descKey: 'centralSettings.flowRules.templates.defaultDesc',
    source: DEFAULT_FLOW_RULES,
  },
  {
    id: 'ipv4Only',
    labelKey: 'centralSettings.flowRules.templates.ipv4Only',
    descKey: 'centralSettings.flowRules.templates.ipv4OnlyDesc',
    source: `# Allow only IPv4 and ARP traffic
drop
\tnot ethertype ipv4
\tand not ethertype arp
;

accept;
`,
  },
  {
    id: 'hubAndSpoke',
    labelKey: 'centralSettings.flowRules.templates.hubAndSpoke',
    descKey: 'centralSettings.flowRules.templates.hubAndSpokeDesc',
    source: `# Isolate ordinary clients; allow traffic to/from gateways only
tag role
\tid 100
\tdefault client
\tenum 0 client
\tenum 1 gateway
;

# Always allow IPv4 ARP
accept ethertype arp;

# Drop non-IPv4/IPv6 traffic
drop
\tnot ethertype ipv4
\tand not ethertype ipv6
;

# Allow traffic if either side is tagged as gateway
accept
\tteq role gateway
;

# Drop direct traffic between non-gateway clients
drop;
`,
  },
  {
    id: 'deptAndSsh',
    labelKey: 'centralSettings.flowRules.templates.deptAndSsh',
    descKey: 'centralSettings.flowRules.templates.deptAndSshDesc',
    source: `# Example using capability, enum tag, and flag tag
drop
\tnot ethertype ipv4
\tand not ethertype arp
\tand not ethertype ipv6
;

# Capability: outgoing SSH (TCP port 22)
cap ssh
\tid 1000
\taccept
\t\tipprotocol tcp
\t\tand dport 22
\t;
;

# Tag: department enum
tag department
\tid 1000
\tenum 100 sales
\tenum 200 marketing
\tenum 300 accounting
\tenum 400 engineering
;

# Tag: permissions bit flags
tag perms
\tid 1001
\tflag 0 admin
\tflag 1 readonly
;

# Accept traffic between members in the same department
accept
\ttdiff department 0
;

# Accept remaining traffic by default
accept;
`,
  },
];

export interface FlowRulesCompileError {
  line: number;
  column: number;
  message: string;
}

export interface CompiledTagEntry {
  id: number;
  default: number | null;
}

export interface FlowRulesCompileResult {
  ok: boolean;
  error: FlowRulesCompileError | null;
  rules: any[];
  capabilities: CompiledCapability[];
  tags: CompiledTagEntry[];
  capabilitiesByName: Record<string, number>;
  tagsByName: Record<string, CompiledTagDefinition>;
}

export function compileFlowRules(source: string): FlowRulesCompileResult {
  const rules: any[] = [];
  const caps: Record<string, CompiledCapability> = {};
  const tags: Record<string, CompiledTagDefinition> = {};

  const err = compile(source ?? '', rules, caps, tags);
  if (err) {
    return {
      ok: false,
      error: {
        line: err[0],
        column: err[1],
        message: err[2],
      },
      rules: [],
      capabilities: [],
      tags: [],
      capabilitiesByName: {},
      tagsByName: {},
    };
  }

  const capabilities: CompiledCapability[] = [];
  const capabilitiesByName: Record<string, number> = {};
  for (const name of Object.keys(caps)) {
    capabilities.push(caps[name]);
    capabilitiesByName[name] = caps[name].id;
  }

  const tagEntries: CompiledTagEntry[] = [];
  for (const name of Object.keys(tags)) {
    const tag = tags[name];
    const dfl = tag.default;
    tagEntries.push({
      id: tag.id,
      default: dfl || dfl === 0 ? dfl : null,
    });
  }

  return {
    ok: true,
    error: null,
    rules,
    capabilities,
    tags: tagEntries,
    capabilitiesByName,
    tagsByName: tags,
  };
}

export interface NetworkCapabilityDef {
  id: number;
  name: string;
  default: boolean;
}

export interface NetworkTagDef {
  id: number;
  name: string;
  default: number | null;
  enums: Record<string, number>;
  flags: Record<string, number>;
}

export function extractNetworkCapabilities(
  network: CentralNetwork | null | undefined,
): NetworkCapabilityDef[] {
  if (!network) return [];
  const map = new Map<number, NetworkCapabilityDef>();

  const configCaps = Array.isArray(network.config?.capabilities)
    ? network.config.capabilities
    : [];
  for (const c of configCaps) {
    if (typeof c?.id === 'number') {
      map.set(c.id, {
        id: c.id,
        name: `#${c.id}`,
        default: Boolean(c.default),
      });
    }
  }

  const byName = network.capabilitiesByName;
  if (byName && typeof byName === 'object') {
    for (const [name, raw] of Object.entries(byName)) {
      const id = typeof raw === 'number' ? raw : typeof (raw as any)?.id === 'number' ? (raw as any).id : -1;
      if (id < 0) continue;
      const existing = map.get(id);
      map.set(id, {
        id,
        name,
        default: existing?.default ?? Boolean((raw as any)?.default),
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.id - b.id);
}

export function extractNetworkTags(
  network: CentralNetwork | null | undefined,
): NetworkTagDef[] {
  if (!network) return [];
  const map = new Map<number, NetworkTagDef>();

  const configTags = Array.isArray(network.config?.tags)
    ? network.config.tags
    : [];
  for (const t of configTags) {
    if (typeof t?.id === 'number') {
      const dfl = t.default;
      map.set(t.id, {
        id: t.id,
        name: `#${t.id}`,
        default: typeof dfl === 'number' ? dfl : null,
        enums: {},
        flags: {},
      });
    }
  }

  const byName = network.tagsByName;
  if (byName && typeof byName === 'object') {
    for (const [name, raw] of Object.entries(byName)) {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'number') continue;
      const existing = map.get(raw.id);
      const dfl = typeof raw.default === 'number' ? raw.default : existing?.default ?? null;
      map.set(raw.id, {
        id: raw.id,
        name,
        default: dfl,
        enums: raw.enums && typeof raw.enums === 'object' ? raw.enums : {},
        flags: raw.flags && typeof raw.flags === 'object' ? raw.flags : {},
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.id - b.id);
}
