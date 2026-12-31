<script lang="ts">
  import { onMount } from "svelte";
  import { pop, push } from "@/lib/router";
  import { t } from "svelte-i18n";
  import {
    ArrowLeft,
    RefreshCw,
    Settings,
    Loader2,
    Activity,
    Gauge,
    Clock,
    Shield,
    ShieldCheck,
    ShieldAlert,
    AlertTriangle,
    Plus,
    Trash2,
    Play,
    Ban,
  } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import Input from "@/lib/components/ui/input/Input.svelte";
  import NetworkStatusCard from "@/lib/components/custom/NetworkStatusCard.svelte";
  import PeerCard from "@/lib/components/custom/PeerCard.svelte";
  import { MoonGuardApi, MoonGuardApiError } from "@/api/moonGuard";
  import { moonGuardStore } from "@/stores/moonGuard";
  import { appStore } from "@/stores/app";
  import { toast } from "@/stores/toast";
  import { confirm as confirmStore } from "@/stores/confirm";
  import { cn, afterNextPaint, copyToClipboard } from "@/lib/utils";
  import type { LocalPeer, MoonGuardOnlinePeer, MoonGuardServer } from "@/types/zerotier";

  const NODE_ID_REGEX = /^[0-9a-fA-F]{10}$/;

  export let params: { id?: string } = {};

  $: serverId = params?.id || "";
  $: server = $moonGuardStore.servers.find((s) => s.id === serverId) || null;
  $: status = serverId ? $moonGuardStore.statusById[serverId] || null : null;
  $: loading = serverId ? Boolean($moonGuardStore.loadingById[serverId]) : false;
  $: loadError = serverId ? $moonGuardStore.errorById[serverId] || null : null;
  $: isAuthError =
    loadError instanceof MoonGuardApiError && loadError.isAuthError;
  $: isRateLimited =
    loadError instanceof MoonGuardApiError && loadError.isRateLimited;
  $: isTlsError =
    loadError instanceof MoonGuardApiError && loadError.isTlsError;

  let initialized = false;
  let runningCheck = false;
  let newNodeId = "";
  let newNote = "";
  let addingWhitelist = false;
  let busyPeers = new Set<string>();
  let busyIps = new Set<string>();
  let clearingBanned = false;

  $: normalizedNewNodeId = newNodeId.trim().toLowerCase();
  $: isNewNodeIdValid = NODE_ID_REGEX.test(normalizedNewNodeId);

  $: rateStatus = (() => {
    if (!status) return "default" as const;
    const rate = status.traffic_stats.last_rate_mb_per_sec;
    const threshold = status.traffic_policy.rate_mb_per_sec_threshold;
    if (threshold > 0 && rate >= threshold) return "error" as const;
    if (threshold > 0 && rate >= threshold * 0.8) return "warning" as const;
    return "default" as const;
  })();

  $: hourlyStatus = (() => {
    if (!status) return "default" as const;
    const hourly = status.traffic_stats.hourly_mb;
    const threshold = status.traffic_policy.hourly_mb_threshold;
    if (threshold > 0 && hourly >= threshold) return "error" as const;
    if (threshold > 0 && hourly >= threshold * 0.8) return "warning" as const;
    return "default" as const;
  })();

  function setPeerBusy(id: string, busy: boolean) {
    if (busy) busyPeers.add(id);
    else busyPeers.delete(id);
    busyPeers = busyPeers;
  }

  function setIpBusy(ip: string, busy: boolean) {
    if (busy) busyIps.add(ip);
    else busyIps.delete(ip);
    busyIps = busyIps;
  }

  function mapPeerPaths(peer: MoonGuardOnlinePeer): LocalPeer["paths"] {
    const rxTs =
      peer.last_rx_ago_sec !== null && peer.last_rx_ago_sec >= 0
        ? Date.now() - peer.last_rx_ago_sec * 1000
        : 0;
    return (peer.paths || []).map((address) => ({
      address,
      lastSend: rxTs,
      lastReceive: rxTs,
      active: true,
      preferred: false,
    }));
  }

  function formatDuration(sec: number): string {
    if (!sec || sec <= 0) return $t("moonGuard.banned.expired");
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  async function handleCopy(text: string) {
    const ok = await copyToClipboard(text);
    if (ok) toast.success($t("common.copied"));
    else toast.error($t("common.copyFailed"));
  }

  function formatErrorMessage(err: Error | null): string {
    if (!err) return "";
    if (err instanceof MoonGuardApiError) {
      if (err.isAuthError) return $t("moonGuard.errors.authFailed");
      if (err.isRateLimited) return $t("moonGuard.errors.rateLimited");
      if (err.isTlsError) return $t("moonGuard.errors.tlsFailed");
    }
    return $t("moonGuard.errors.loadFailed", { values: { error: err.message } });
  }

  async function refreshStatus(target: MoonGuardServer | null = server) {
    if (!target || loading) return;
    try {
      await moonGuardStore.loadStatus(target);
    } catch {
      // Error is stored in moonGuardStore and displayed prominently
    }
  }

  async function handleRunCheck() {
    if (!server || runningCheck) return;
    runningCheck = true;
    try {
      await MoonGuardApi.runCheck(server);
      toast.success($t("moonGuard.channels.checkSuccess"));
      await refreshStatus(server);
    } catch (err: any) {
      toast.error(
        $t("moonGuard.channels.checkFailed", {
          values: { error: err?.message || err },
        }),
      );
    } finally {
      runningCheck = false;
    }
  }

  async function handleAllowPeer(peer: MoonGuardOnlinePeer) {
    if (!server || busyPeers.has(peer.address)) return;
    setPeerBusy(peer.address, true);
    try {
      await MoonGuardApi.addWhitelist(server, peer.address, peer.note || "");
      toast.success(
        $t("moonGuard.peers.allowSuccess", { values: { id: peer.address } }),
      );
      await refreshStatus(server);
    } catch (err: any) {
      toast.error(
        $t("moonGuard.peers.allowFailed", {
          values: { error: err?.message || err },
        }),
      );
    } finally {
      setPeerBusy(peer.address, false);
    }
  }

  async function handleAddWhitelist() {
    if (!server || !isNewNodeIdValid || addingWhitelist) return;
    addingWhitelist = true;
    try {
      await MoonGuardApi.addWhitelist(server, normalizedNewNodeId, newNote);
      toast.success(
        $t("moonGuard.whitelist.addSuccess", {
          values: { id: normalizedNewNodeId },
        }),
      );
      newNodeId = "";
      newNote = "";
      await refreshStatus(server);
    } catch (err: any) {
      toast.error(
        $t("moonGuard.whitelist.addFailed", {
          values: { error: err?.message || err },
        }),
      );
    } finally {
      addingWhitelist = false;
    }
  }

  function handleRemoveWhitelist(nodeId: string) {
    if (!server) return;
    const targetServer = server;
    confirmStore.open({
      title: $t("moonGuard.whitelist.removeTitle"),
      message: $t("moonGuard.whitelist.removeMessage", {
        values: { id: nodeId },
      }),
      confirmText: $t("moonGuard.whitelist.removeConfirm"),
      variant: "destructive",
      onConfirm: async () => {
        setPeerBusy(nodeId, true);
        try {
          await MoonGuardApi.removeWhitelist(targetServer, nodeId);
          toast.success(
            $t("moonGuard.whitelist.removeSuccess", { values: { id: nodeId } }),
          );
          await refreshStatus(targetServer);
        } catch (err: any) {
          toast.error(
            $t("moonGuard.whitelist.removeFailed", {
              values: { error: err?.message || err },
            }),
          );
        } finally {
          setPeerBusy(nodeId, false);
        }
      },
    });
  }

  async function handleUnbanIp(ip: string) {
    if (!server || busyIps.has(ip)) return;
    setIpBusy(ip, true);
    try {
      await MoonGuardApi.unbanIp(server, ip);
      toast.success($t("moonGuard.banned.unbanSuccess", { values: { ip } }));
      await refreshStatus(server);
    } catch (err: any) {
      toast.error(
        $t("moonGuard.banned.unbanFailed", {
          values: { error: err?.message || err },
        }),
      );
    } finally {
      setIpBusy(ip, false);
    }
  }

  function handleClearBanned() {
    if (!server || !status || status.banned_ips.length === 0) return;
    const targetServer = server;
    confirmStore.open({
      title: $t("moonGuard.banned.clearTitle"),
      message: $t("moonGuard.banned.clearMessage", {
        values: { count: status.banned_ips.length },
      }),
      confirmText: $t("moonGuard.banned.clearConfirm"),
      variant: "destructive",
      onConfirm: async () => {
        clearingBanned = true;
        try {
          await MoonGuardApi.clearBanned(targetServer);
          toast.success($t("moonGuard.banned.clearSuccess"));
          await refreshStatus(targetServer);
        } catch (err: any) {
          toast.error(
            $t("moonGuard.banned.clearFailed", {
              values: { error: err?.message || err },
            }),
          );
        } finally {
          clearingBanned = false;
        }
      },
    });
  }

  onMount(() => {
    return afterNextPaint(async () => {
      await moonGuardStore.loadServers();
      initialized = true;
      const found = $moonGuardStore.servers.find((s) => s.id === serverId);
      if (found) {
        await refreshStatus(found);
      }
    });
  });
</script>

<div class="p-4 space-y-5 pb-24">
  <div
    class="sticky top-0 z-50 bg-background/95 py-4 -mt-4 -mx-4 px-4 border-b flex items-center justify-between gap-2"
  >
    <div class="flex items-center gap-2 min-w-0">
      <Button variant="ghost" size="icon" class="shrink-0" on:click={() => pop()}>
        <ArrowLeft class="h-6 w-6" />
      </Button>
      <div class="min-w-0">
        <h1 class="text-xl font-bold tracking-tight truncate">
          {server?.name || $t("moonGuard.title")}
        </h1>
        {#if status}
          <p class="text-xs text-muted-foreground font-mono truncate">
            {$t("moonGuard.subtitle", {
              values: { host: status.hostname, port: status.moon_port },
            })}
          </p>
        {:else if server}
          <p class="text-xs text-muted-foreground font-mono truncate">
            {server.baseUrl}
          </p>
        {/if}
      </div>
    </div>

    {#if server}
      <div class="flex items-center gap-2 shrink-0">
        <Button
          variant="outline"
          size="icon"
          disabled={loading}
          on:click={() => refreshStatus(server)}
        >
          <RefreshCw class={cn("h-4 w-4", loading && "animate-spin")} />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label={$t("moonGuard.settingsTitle")}
          on:click={() => push(`/moons/guard/${server.id}/settings`)}
        >
          <Settings class="h-4 w-4" />
        </Button>
      </div>
    {/if}
  </div>

  {#if !initialized && !server}
    <div class="flex flex-col items-center justify-center p-12 text-muted-foreground">
      <Loader2 class="h-8 w-8 animate-spin mb-3" />
      <p class="text-sm">{$t("common.loading")}</p>
    </div>
  {:else if !server}
    <div class="border border-dashed rounded-xl p-8 text-center space-y-3">
      <p class="text-sm text-muted-foreground">{$t("moonGuard.notFound")}</p>
      <Button variant="outline" size="sm" on:click={() => pop()}>
        {$t("moonGuard.backToMoons")}
      </Button>
    </div>
  {:else if loading && !status}
    <div class="flex flex-col items-center justify-center p-12 text-muted-foreground">
      <Loader2 class="h-8 w-8 animate-spin mb-3" />
      <p class="text-sm">{$t("common.loading")}</p>
    </div>
  {:else if loadError && !status}
    <div
      class="border border-destructive/30 bg-destructive/5 rounded-xl p-5 space-y-3"
    >
      <div class="flex items-start gap-2.5 text-destructive">
        <AlertTriangle class="h-5 w-5 shrink-0 mt-0.5" />
        <div class="space-y-1.5 min-w-0">
          <p class="text-sm font-medium break-words">
            {formatErrorMessage(loadError)}
          </p>
          {#if isAuthError || isRateLimited}
            <p class="text-xs leading-relaxed">
              {$t("moonGuard.errors.fail2banHint")}
            </p>
          {/if}
          {#if isTlsError}
            <p class="text-xs text-muted-foreground leading-relaxed">
              {$t("moonGuard.form.allowInsecureTlsDesc")}
            </p>
          {/if}
        </div>
      </div>
      <div class="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          on:click={() => push(`/moons/guard/${server.id}/settings`)}
        >
          <Settings class="h-3.5 w-3.5 mr-1.5" />
          {$t("moonGuard.errors.goSettings")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={loading}
          on:click={() => refreshStatus(server)}
        >
          <RefreshCw class={cn("h-3.5 w-3.5 mr-1.5", loading && "animate-spin")} />
          {$t("common.retry")}
        </Button>
      </div>
    </div>
  {:else if status}
    {#if loadError}
      <div
        class="border border-destructive/30 bg-destructive/5 rounded-xl px-4 py-3 text-xs text-destructive flex items-start gap-2"
      >
        <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" />
        <div class="space-y-1 min-w-0 break-words">
          <div>{formatErrorMessage(loadError)}</div>
          {#if isAuthError || isRateLimited}
            <div class="font-medium">{$t("moonGuard.errors.fail2banHint")}</div>
          {/if}
        </div>
      </div>
    {/if}

    <!-- Overview & Traffic Cards (reusing NetworkStatusCard) -->
    <div class="grid grid-cols-2 gap-3">
      <NetworkStatusCard
        class="min-w-0 p-3.5"
        title={$t("moonGuard.stats.totalTraffic")}
        value={`${status.traffic_stats.total_in_mb} / ${status.traffic_stats.total_out_mb}`}
        subtitle="MB"
        icon={Activity}
      />
      <NetworkStatusCard
        class="min-w-0 p-3.5"
        title={$t("moonGuard.stats.currentRate")}
        value={`${status.traffic_stats.last_rate_mb_per_sec}`}
        subtitle={$t("moonGuard.stats.rateThreshold", {
          values: { value: status.traffic_policy.rate_mb_per_sec_threshold },
        })}
        status={rateStatus}
        icon={Gauge}
      />
      <NetworkStatusCard
        class="min-w-0 p-3.5"
        title={$t("moonGuard.stats.hourlyTraffic")}
        value={`${status.traffic_stats.hourly_mb} MB`}
        subtitle={$t("moonGuard.stats.hourlyThreshold", {
          values: { value: status.traffic_policy.hourly_mb_threshold },
        })}
        status={hourlyStatus}
        icon={Clock}
      />
      <NetworkStatusCard
        class="min-w-0 p-3.5"
        title={$t("moonGuard.stats.autoBan")}
        value={status.ban.enabled
          ? $t("moonGuard.stats.enabled")
          : $t("moonGuard.stats.disabled")}
        subtitle={$t("moonGuard.stats.banSubtitle", {
          values: {
            hours: status.ban.duration_hours,
            count: status.banned_ips.length,
          },
        })}
        status={status.ban.enabled ? "success" : "warning"}
        icon={Shield}
      />
    </div>

    <!-- Channels & Quick Check -->
    <div class="bg-card text-card-foreground border rounded-xl p-4 shadow-sm space-y-3 w-full min-w-0">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <h2 class="text-sm font-semibold">{$t("moonGuard.channels.title")}</h2>
          <p class="text-[11px] text-muted-foreground font-mono">
            {$t("moonGuard.channels.updatedAt", { values: { time: status.time_str } })}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={runningCheck}
          on:click={handleRunCheck}
        >
          {#if runningCheck}
            <Loader2 class="h-3.5 w-3.5 animate-spin mr-1.5" />
          {:else}
            <Play class="h-3.5 w-3.5 mr-1.5" />
          {/if}
          {$t("moonGuard.channels.runCheck")}
        </Button>
      </div>
      <div class="flex flex-wrap gap-2">
        <div
          class="text-xs px-2.5 py-1 rounded-md border flex items-center gap-1.5 bg-muted/40"
        >
          <span class="text-muted-foreground">{$t("moonGuard.channels.aibot")}:</span>
          {#if status.channels.wecom_aibot.configured}
            <span
              class={cn(
                "font-medium",
                status.channels.wecom_aibot.connected
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400",
              )}
            >
              {status.channels.wecom_aibot.connected
                ? $t("moonGuard.channels.online")
                : $t("moonGuard.channels.offline")}
            </span>
          {:else}
            <span class="text-muted-foreground">
              {$t("moonGuard.channels.unconfigured")}
            </span>
          {/if}
        </div>
        <div
          class="text-xs px-2.5 py-1 rounded-md border flex items-center gap-1.5 bg-muted/40"
        >
          <span class="text-muted-foreground">{$t("moonGuard.channels.wecomBot")}:</span>
          <span
            class={cn(
              "font-medium",
              status.channels.wecom_bot.configured
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-muted-foreground",
            )}
          >
            {status.channels.wecom_bot.configured
              ? $t("moonGuard.channels.configured")
              : $t("moonGuard.channels.unconfigured")}
          </span>
        </div>
      </div>
    </div>

    <!-- Online Peers (reusing PeerCard) -->
    <div class="space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-medium text-muted-foreground uppercase tracking-wider">
          {$t("moonGuard.peers.title")} ({status.online_peers.length})
        </h2>
      </div>
      {#if status.online_peers.length === 0}
        <div class="border border-dashed rounded-xl p-6 text-center text-sm text-muted-foreground">
          {$t("moonGuard.peers.empty")}
        </div>
      {:else}
        <div class="grid grid-cols-1 gap-3">
          {#each status.online_peers as peer (peer.address)}
            {@const busy = busyPeers.has(peer.address)}
            <PeerCard
              id={peer.address}
              role={peer.role === "PLANET" || peer.role === "MOON" ? peer.role : "LEAF"}
              memberName={peer.note}
              version={peer.version === "-" ? "" : peer.version}
              latency={peer.latency_ms}
              paths={mapPeerPaths(peer)}
            >
              <svelte:fragment slot="badges">
                {#if !peer.allowed}
                  <span
                    class="text-[10px] px-1.5 py-0.5 rounded font-bold bg-destructive/15 text-destructive inline-flex items-center gap-0.5"
                  >
                    <ShieldAlert class="h-2.5 w-2.5" />
                    {$t("moonGuard.peers.stranger")}
                  </span>
                {:else if peer.role === "LEAF"}
                  <span
                    class="text-[10px] px-1.5 py-0.5 rounded font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 inline-flex items-center gap-0.5"
                  >
                    <ShieldCheck class="h-2.5 w-2.5" />
                    {$t("moonGuard.peers.whitelisted")}
                  </span>
                {/if}
              </svelte:fragment>
              <svelte:fragment slot="actions">
                {#if !peer.allowed}
                  <Button
                    size="sm"
                    variant="outline"
                    class="h-7 text-xs text-emerald-600 dark:text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/10"
                    disabled={busy}
                    on:click={() => handleAllowPeer(peer)}
                  >
                    {#if busy}
                      <Loader2 class="h-3.5 w-3.5 animate-spin mr-1" />
                    {:else}
                      <ShieldCheck class="h-3.5 w-3.5 mr-1" />
                    {/if}
                    {$t("moonGuard.peers.allowAndUnban")}
                  </Button>
                {/if}
              </svelte:fragment>
            </PeerCard>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Whitelist -->
    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-medium text-muted-foreground uppercase tracking-wider">
          {$t("moonGuard.whitelist.title")} ({status.whitelist.length})
        </h2>
        {#if $appStore.nodeId && NODE_ID_REGEX.test($appStore.nodeId)}
          <button
            type="button"
            class="text-xs px-2 py-0.5 rounded border border-primary/30 text-primary hover:bg-primary/10 transition-colors"
            on:click={() => (newNodeId = $appStore.nodeId || "")}
          >
            {$t("moonGuard.whitelist.fillLocalId")}
          </button>
        {/if}
      </div>

      <form
        class="bg-card border rounded-xl p-3 shadow-sm space-y-2 w-full min-w-0"
        on:submit|preventDefault={handleAddWhitelist}
      >
        <div class="flex gap-2">
          <Input
            placeholder={$t("moonGuard.whitelist.nodeIdPlaceholder")}
            maxlength={10}
            bind:value={newNodeId}
            disabled={addingWhitelist}
            class="font-mono uppercase flex-1 min-w-0"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!isNewNodeIdValid || addingWhitelist}
            class="shrink-0"
          >
            {#if addingWhitelist}
              <Loader2 class="h-4 w-4 animate-spin" />
            {:else}
              <Plus class="h-4 w-4 mr-1" />
              {$t("moonGuard.whitelist.add")}
            {/if}
          </Button>
        </div>
        <Input
          placeholder={$t("moonGuard.whitelist.notePlaceholder")}
          bind:value={newNote}
          disabled={addingWhitelist}
          class="text-sm"
        />
      </form>

      {#if status.whitelist.length === 0}
        <div class="border border-dashed rounded-xl p-6 text-center text-sm text-muted-foreground">
          {$t("moonGuard.whitelist.empty")}
        </div>
      {:else}
        <div class="grid grid-cols-1 gap-2">
          {#each status.whitelist as item (item.node_id)}
            <div
              class="bg-card border rounded-xl px-4 py-3 shadow-sm flex items-center justify-between gap-2 w-full min-w-0"
            >
              <div class="min-w-0 flex-1 space-y-0.5">
                <div class="flex items-center gap-2 min-w-0">
                  <span
                    class={cn(
                      "h-2 w-2 rounded-full shrink-0",
                      item.online ? "bg-emerald-500" : "bg-muted-foreground/40",
                    )}
                    title={item.online
                      ? $t("moonGuard.whitelist.online")
                      : $t("moonGuard.whitelist.offline")}
                  ></span>
                  <button
                    type="button"
                    class="font-mono font-semibold text-sm active:opacity-70"
                    on:click={() => handleCopy(item.node_id)}
                  >
                    {item.node_id}
                  </button>
                  <span class="text-[10px] text-muted-foreground shrink-0">
                    {item.online
                      ? $t("moonGuard.whitelist.online")
                      : $t("moonGuard.whitelist.offline")}
                  </span>
                </div>
                {#if item.note}
                  <div class="text-xs text-muted-foreground truncate pl-4">
                    {item.note}
                  </div>
                {/if}
              </div>
              <Button
                variant="ghost"
                size="icon"
                class="h-8 w-8 shrink-0 text-destructive hover:bg-destructive/10"
                disabled={busyPeers.has(item.node_id)}
                on:click={() => handleRemoveWhitelist(item.node_id)}
              >
                <Trash2 class="h-4 w-4" />
              </Button>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Banned IPs -->
    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-medium text-muted-foreground uppercase tracking-wider">
          {$t("moonGuard.banned.title")} ({status.banned_ips.length})
        </h2>
        <Button
          variant="outline"
          size="sm"
          class="h-7 text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
          disabled={status.banned_ips.length === 0 || clearingBanned}
          on:click={handleClearBanned}
        >
          {#if clearingBanned}
            <Loader2 class="h-3.5 w-3.5 animate-spin mr-1" />
          {:else}
            <Trash2 class="h-3.5 w-3.5 mr-1" />
          {/if}
          {$t("moonGuard.banned.clearAll")}
        </Button>
      </div>

      {#if status.banned_ips.length === 0}
        <div class="border border-dashed rounded-xl p-6 text-center text-sm text-muted-foreground">
          {$t("moonGuard.banned.empty")}
        </div>
      {:else}
        <div class="grid grid-cols-1 gap-2">
          {#each status.banned_ips as item (item.ip)}
            <div
              class="bg-card border rounded-xl px-4 py-3 shadow-sm flex items-center justify-between gap-3 w-full min-w-0"
            >
              <div class="min-w-0 flex-1 space-y-1">
                <button
                  type="button"
                  class="block w-full overflow-x-auto no-scrollbar whitespace-nowrap text-left font-mono font-semibold text-sm active:opacity-70"
                  title={item.ip}
                  on:click={() => handleCopy(item.ip)}
                >
                  {item.ip}
                </button>
                <div class="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                  {#if item.node_id}
                    <span class="font-mono">
                      {$t("moonGuard.banned.nodeLabel", { values: { id: item.node_id } })}
                    </span>
                  {/if}
                  <span class="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <Ban class="h-3 w-3" />
                    {$t("moonGuard.banned.remaining", {
                      values: { time: formatDuration(item.remaining_sec) },
                    })}
                  </span>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                class="h-7 text-xs shrink-0"
                disabled={busyIps.has(item.ip)}
                on:click={() => handleUnbanIp(item.ip)}
              >
                {#if busyIps.has(item.ip)}
                  <Loader2 class="h-3.5 w-3.5 animate-spin" />
                {:else}
                  {$t("moonGuard.banned.unban")}
                {/if}
              </Button>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>
