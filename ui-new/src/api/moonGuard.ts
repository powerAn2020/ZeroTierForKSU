import { KsuApi } from './ksu';
import { signMoonGuardRequest } from '@/lib/hmacSha256';
import type {
  MoonGuardHealth,
  MoonGuardLogs,
  MoonGuardPolicy,
  MoonGuardServer,
  MoonGuardStatus,
} from '@/types/zerotier';

const MODDIR = '/data/adb/modules/ZeroTierForKSU';
const STATUS_MARKER_REGEX = /\n?__HTTP_STATUS__:(\d+)\s*$/;
const CURL_ERROR_REGEX = /^CURL_ERROR:(\d+):([\s\S]*)$/;

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('Base URL is required');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid Base URL');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('URL must start with https:// or http://');
  }
  return trimmed;
}

export class MoonGuardApiError extends Error {
  httpStatus?: number;
  curlCode?: number;
  isAuthError: boolean;
  isRateLimited: boolean;
  isTlsError: boolean;
  serverMessage?: string;

  constructor(
    message: string,
    opts: {
      httpStatus?: number;
      curlCode?: number;
      serverMessage?: string;
    } = {},
  ) {
    super(message);
    this.name = 'MoonGuardApiError';
    this.httpStatus = opts.httpStatus;
    this.curlCode = opts.curlCode;
    this.serverMessage = opts.serverMessage;
    this.isAuthError = opts.httpStatus === 401;
    this.isRateLimited = opts.httpStatus === 429;
    this.isTlsError =
      opts.curlCode === 60 ||
      opts.curlCode === 51 ||
      opts.curlCode === 58 ||
      opts.curlCode === 77;
  }
}

export class MoonGuardApi {
  static async getServers(): Promise<MoonGuardServer[]> {
    try {
      const res = await KsuApi.exec(`sh ${MODDIR}/api.sh moon-guard config get`);
      if (!res || !res.trim()) return [];
      const parsed = JSON.parse(res);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is MoonGuardServer =>
          item &&
          typeof item.id === 'string' &&
          typeof item.baseUrl === 'string' &&
          typeof item.secret === 'string',
      );
    } catch (e) {
      console.error('[MoonGuard] Failed to parse server configs', e);
      return [];
    }
  }

  static async saveServers(servers: MoonGuardServer[]): Promise<void> {
    const payload = toBase64Utf8(JSON.stringify(servers));
    await KsuApi.exec(`sh ${MODDIR}/api.sh moon-guard config set "${payload}"`);
  }

  static async request<T>(
    server: Pick<MoonGuardServer, 'baseUrl' | 'secret' | 'allowInsecureTls'>,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    pathAndQuery: string,
    payload?: unknown,
  ): Promise<T> {
    const base = normalizeBaseUrl(server.baseUrl);
    if (!server.secret || !server.secret.trim()) {
      throw new MoonGuardApiError('HMAC secret is required', { httpStatus: 401 });
    }

    const fullUrlStr = `${base}${pathAndQuery.startsWith('/') ? '' : '/'}${pathAndQuery}`;
    const parsedUrl = new URL(fullUrlStr);
    const canonicalPathAndQuery = `${parsedUrl.pathname}${parsedUrl.search}`;
    const rawBody = payload !== undefined ? JSON.stringify(payload) : '';

    const signed = signMoonGuardRequest({
      secret: server.secret.trim(),
      method,
      pathAndQuery: canonicalPathAndQuery,
      rawBody,
    });

    const urlB64 = toBase64Utf8(parsedUrl.toString());
    const insecureFlag = server.allowInsecureTls ? '1' : '0';
    const bodyArg = rawBody ? ` "${toBase64Utf8(rawBody)}"` : '';
    const cmd = `sh ${MODDIR}/api.sh moon-guard request ${method} "${urlB64}" "${signed.timestamp}" "${signed.nonce}" "${signed.signature}" "${insecureFlag}"${bodyArg}`;

    let rawOutput: string;
    try {
      rawOutput = await KsuApi.exec(cmd);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err ?? '');
      const curlMatch = msg.trim().match(CURL_ERROR_REGEX);
      if (curlMatch) {
        const curlCode = Number(curlMatch[1]);
        const detail = (curlMatch[2] || '').trim() || `curl exit ${curlCode}`;
        throw new MoonGuardApiError(detail, { curlCode });
      }
      throw new MoonGuardApiError(msg || 'Request failed');
    }

    const markerMatch = rawOutput.match(STATUS_MARKER_REGEX);
    if (!markerMatch) {
      throw new MoonGuardApiError('Unexpected response format from proxy');
    }

    const httpStatus = Number(markerMatch[1]);
    const responseBody = rawOutput.slice(0, markerMatch.index).trim();

    let parsedBody: any = {};
    if (responseBody) {
      try {
        parsedBody = JSON.parse(responseBody);
      } catch {
        parsedBody = { raw: responseBody };
      }
    }

    if (httpStatus < 200 || httpStatus >= 300) {
      const serverMessage =
        typeof parsedBody?.error === 'string'
          ? parsedBody.error
          : typeof parsedBody?.message === 'string'
            ? parsedBody.message
            : typeof parsedBody?.raw === 'string'
              ? parsedBody.raw
              : `HTTP ${httpStatus}`;
      throw new MoonGuardApiError(serverMessage, {
        httpStatus,
        serverMessage,
      });
    }

    return parsedBody as T;
  }

  static health(server: Pick<MoonGuardServer, 'baseUrl' | 'secret' | 'allowInsecureTls'>) {
    return this.request<MoonGuardHealth>(server, 'GET', '/api/v1/health');
  }

  static getStatus(server: MoonGuardServer) {
    return this.request<MoonGuardStatus>(server, 'GET', '/api/v1/status');
  }

  static getWhitelist(server: MoonGuardServer) {
    return this.request<{ ok: boolean; whitelist: MoonGuardStatus['whitelist'] }>(
      server,
      'GET',
      '/api/v1/whitelist',
    );
  }

  static addWhitelist(server: MoonGuardServer, nodeId: string, note: string = '') {
    return this.request<{ ok: boolean; message?: string; node_id: string }>(
      server,
      'POST',
      '/api/v1/whitelist',
      { node_id: nodeId.trim().toLowerCase(), note: note.trim() },
    );
  }

  static removeWhitelist(server: MoonGuardServer, nodeId: string) {
    return this.request<{ ok: boolean; message?: string }>(
      server,
      'DELETE',
      `/api/v1/whitelist/${encodeURIComponent(nodeId.trim().toLowerCase())}`,
    );
  }

  static getBanned(server: MoonGuardServer) {
    return this.request<{ ok: boolean; banned_ips: MoonGuardStatus['banned_ips'] }>(
      server,
      'GET',
      '/api/v1/banned',
    );
  }

  static unbanIp(server: MoonGuardServer, ip: string) {
    return this.request<{ ok: boolean; message?: string }>(
      server,
      'DELETE',
      `/api/v1/banned/${encodeURIComponent(ip.trim())}`,
    );
  }

  static clearBanned(server: MoonGuardServer) {
    return this.request<{ ok: boolean; message?: string }>(
      server,
      'POST',
      '/api/v1/banned/clear',
    );
  }

  static getLogs(server: MoonGuardServer, lines: number = 15) {
    const safeLines = Math.max(1, Math.min(100, Math.floor(lines) || 15));
    return this.request<MoonGuardLogs>(
      server,
      'GET',
      `/api/v1/logs?lines=${safeLines}`,
    );
  }

  static getPolicy(server: MoonGuardServer) {
    return this.request<MoonGuardPolicy>(server, 'GET', '/api/v1/config/policy');
  }

  static updateBanPolicy(
    server: MoonGuardServer,
    body: { enabled?: boolean; duration_hours?: number },
  ) {
    return this.request<{ ok: boolean; message?: string }>(
      server,
      'PUT',
      '/api/v1/policy/ban',
      body,
    );
  }

  static updateThresholdPolicy(
    server: MoonGuardServer,
    body: { rate_mb_per_sec?: number; hourly_mb?: number },
  ) {
    return this.request<{ ok: boolean; message?: string }>(
      server,
      'PUT',
      '/api/v1/policy/threshold',
      body,
    );
  }

  static runCheck(server: MoonGuardServer) {
    return this.request<{ ok: boolean; message?: string }>(
      server,
      'POST',
      '/api/v1/actions/check',
    );
  }

  static testNotify(server: MoonGuardServer, mode: 'notify' | 'card') {
    return this.request<{ ok: boolean; message?: string }>(
      server,
      'POST',
      '/api/v1/actions/test-notify',
      { mode },
    );
  }
}
