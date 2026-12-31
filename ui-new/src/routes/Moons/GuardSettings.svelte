<script lang="ts">
  import { onMount } from "svelte";
  import { pop, replace } from "@/lib/router";
  import { t } from "svelte-i18n";
  import {
    ArrowLeft,
    RefreshCw,
    Loader2,
    ChevronDown,
    ChevronUp,
    Copy,
    Bell,
    CreditCard,
    ScrollText,
    AlertTriangle,
    Trash2,
  } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import Input from "@/lib/components/ui/input/Input.svelte";
  import Label from "@/lib/components/ui/label/Label.svelte";
  import Switch from "@/lib/components/ui/switch/Switch.svelte";
  import Select from "@/lib/components/ui/select/Select.svelte";
  import MoonGuardForm from "@/lib/components/custom/MoonGuardForm.svelte";
  import { MoonGuardApi, MoonGuardApiError } from "@/api/moonGuard";
  import { moonGuardStore } from "@/stores/moonGuard";
  import { toast } from "@/stores/toast";
  import { confirm as confirmStore } from "@/stores/confirm";
  import { cn, afterNextPaint, copyToClipboard } from "@/lib/utils";
  import type { MoonGuardServer } from "@/types/zerotier";

  export let params: { id?: string } = {};

  $: serverId = params?.id || "";
  $: server = $moonGuardStore.servers.find((s) => s.id === serverId) || null;

  let initialized = false;
  let loadingPolicy = false;
  let policyError: Error | null = null;
  let banEnabled = true;
  let banDurationHours = "24";
  let savingBan = false;

  let rateMbPerSec = "5";
  let hourlyMb = "1024";
  let savingThreshold = false;

  let testingNotify: "notify" | "card" | null = null;

  // Lazy collapsible monitor logs
  let logsExpanded = false;
  let logsLoaded = false;
  let logsLoading = false;
  let logsError = "";
  let logLines = "15";
  let logs: string[] = [];

  let savingServer = false;

  $: logLineOptions = [15, 30, 50, 100].map((n) => ({
    value: String(n),
    label: $t("moonGuard.logs.lines", { values: { count: n } }),
  }));

  $: isPolicyAuthError =
    policyError instanceof MoonGuardApiError && policyError.isAuthError;

  function applyPolicyValues(
    ban: { enabled: boolean; duration_hours: number },
    traffic: { rate_mb_per_sec_threshold: number; hourly_mb_threshold: number },
  ) {
    banEnabled = Boolean(ban.enabled);
    banDurationHours = String(ban.duration_hours);
    rateMbPerSec = String(traffic.rate_mb_per_sec_threshold);
    hourlyMb = String(traffic.hourly_mb_threshold);
  }

  async function loadPolicy(target: MoonGuardServer | null = server) {
    if (!target || loadingPolicy) return;
    loadingPolicy = true;
    policyError = null;
    try {
      const policy = await MoonGuardApi.getPolicy(target);
      applyPolicyValues(policy.ban, policy.traffic);
      moonGuardStore.patchCachedPolicy(target.id, {
        ban: policy.ban,
        traffic_policy: policy.traffic,
      });
    } catch (err: unknown) {
      policyError = err instanceof Error ? err : new Error(String(err));
    } finally {
      loadingPolicy = false;
    }
  }

  async function handleSaveBanPolicy() {
    if (!server || savingBan) return;
    const hours = Number(banDurationHours);
    if (!Number.isFinite(hours) || hours <= 0) {
      toast.error($t("moonGuard.policy.invalidDuration"));
      return;
    }
    savingBan = true;
    try {
      await MoonGuardApi.updateBanPolicy(server, {
        enabled: banEnabled,
        duration_hours: hours,
      });
      moonGuardStore.patchCachedPolicy(server.id, {
        ban: { enabled: banEnabled, duration_hours: hours },
      });
      toast.success($t("moonGuard.policy.banSaved"));
    } catch (err: any) {
      toast.error(
        $t("moonGuard.policy.banSaveFailed", {
          values: { error: err?.message || err },
        }),
      );
    } finally {
      savingBan = false;
    }
  }

  async function handleSaveThreshold() {
    if (!server || savingThreshold) return;
    const rate = Number(rateMbPerSec);
    const hourly = Number(hourlyMb);
    if (
      !Number.isFinite(rate) ||
      rate <= 0 ||
      !Number.isFinite(hourly) ||
      hourly <= 0
    ) {
      toast.error($t("moonGuard.policy.invalidThreshold"));
      return;
    }
    savingThreshold = true;
    try {
      await MoonGuardApi.updateThresholdPolicy(server, {
        rate_mb_per_sec: rate,
        hourly_mb: hourly,
      });
      moonGuardStore.patchCachedPolicy(server.id, {
        traffic_policy: {
          rate_mb_per_sec_threshold: rate,
          hourly_mb_threshold: hourly,
        },
      });
      toast.success($t("moonGuard.policy.trafficSaved"));
    } catch (err: any) {
      toast.error(
        $t("moonGuard.policy.trafficSaveFailed", {
          values: { error: err?.message || err },
        }),
      );
    } finally {
      savingThreshold = false;
    }
  }

  async function handleTestNotify(mode: "notify" | "card") {
    if (!server || testingNotify) return;
    testingNotify = mode;
    try {
      await MoonGuardApi.testNotify(server, mode);
      toast.success(
        $t(
          mode === "card"
            ? "moonGuard.notifyTest.cardSuccess"
            : "moonGuard.notifyTest.notifySuccess",
        ),
      );
    } catch (err: any) {
      toast.error(
        $t("moonGuard.notifyTest.failed", {
          values: { error: err?.message || err },
        }),
      );
    } finally {
      testingNotify = null;
    }
  }

  async function fetchLogs(linesOverride?: string) {
    if (!server || logsLoading) return;
    const count = Number(linesOverride ?? logLines) || 15;
    logsLoading = true;
    logsError = "";
    try {
      const res = await MoonGuardApi.getLogs(server, count);
      logs = Array.isArray(res.lines) ? res.lines : [];
      logsLoaded = true;
    } catch (err: unknown) {
      if (err instanceof MoonGuardApiError && err.isAuthError) {
        logsError = `${$t("moonGuard.errors.authFailed")} ${$t("moonGuard.errors.fail2banHint")}`;
      } else {
        logsError = $t("moonGuard.logs.loadFailed", {
          values: { error: err instanceof Error ? err.message : String(err) },
        });
      }
    } finally {
      logsLoading = false;
    }
  }

  function toggleLogs() {
    logsExpanded = !logsExpanded;
    if (logsExpanded && !logsLoaded) {
      fetchLogs();
    }
  }

  function handleLogLinesChange(e: CustomEvent<string>) {
    logLines = e.detail;
    if (logsExpanded) {
      fetchLogs(logLines);
    }
  }

  async function handleCopyLogs() {
    if (logs.length === 0) return;
    const ok = await copyToClipboard(logs.join("\n"));
    if (ok) toast.success($t("common.copied"));
    else toast.error($t("common.copyFailed"));
  }

  async function handleSaveServer(
    e: CustomEvent<Omit<MoonGuardServer, "id" | "createdAt">>,
  ) {
    if (!server || savingServer) return;
    savingServer = true;
    try {
      await moonGuardStore.updateServer(server.id, e.detail);
      toast.success($t("moonGuard.form.saved"));
    } catch (err: any) {
      toast.error(
        $t("moonGuard.form.saveFailed", {
          values: { error: err?.message || err },
        }),
      );
    } finally {
      savingServer = false;
    }
  }

  function handleDeleteServer() {
    if (!server) return;
    const target = server;
    confirmStore.open({
      title: $t("moons.deleteGuard.title"),
      message: $t("moons.deleteGuard.message", { values: { name: target.name } }),
      confirmText: $t("moons.deleteGuard.confirm"),
      variant: "destructive",
      onConfirm: async () => {
        try {
          await moonGuardStore.deleteServer(target.id);
          toast.success($t("moonGuard.form.deleted"));
          replace("/moons");
        } catch (err: any) {
          toast.error(
            $t("moonGuard.form.deleteFailed", {
              values: { error: err?.message || err },
            }),
          );
        }
      },
    });
  }

  onMount(() => {
    return afterNextPaint(async () => {
      await moonGuardStore.loadServers();
      initialized = true;
      const found = $moonGuardStore.servers.find((s) => s.id === serverId);
      if (!found) return;
      const cached = $moonGuardStore.statusById[found.id];
      if (cached) {
        applyPolicyValues(cached.ban, cached.traffic_policy);
      } else {
        await loadPolicy(found);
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
          {$t("moonGuard.settingsTitle")}
        </h1>
        {#if server}
          <p class="text-xs text-muted-foreground truncate">{server.name}</p>
        {/if}
      </div>
    </div>
    {#if server}
      <Button
        variant="outline"
        size="icon"
        disabled={loadingPolicy}
        on:click={() => loadPolicy(server)}
      >
        <RefreshCw class={cn("h-4 w-4", loadingPolicy && "animate-spin")} />
      </Button>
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
  {:else}
    {#if policyError}
      <div
        class="border border-destructive/30 bg-destructive/5 rounded-xl p-4 text-xs text-destructive flex items-start gap-2"
      >
        <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" />
        <div class="space-y-1 min-w-0 break-words">
          <div>
            {isPolicyAuthError
              ? $t("moonGuard.errors.authFailed")
              : $t("moonGuard.policy.loadFailed", {
                  values: { error: policyError.message },
                })}
          </div>
          {#if isPolicyAuthError}
            <div class="font-medium">{$t("moonGuard.errors.fail2banHint")}</div>
          {/if}
        </div>
      </div>
    {/if}

    <!-- Auto-Ban Policy -->
    <div class="bg-card text-card-foreground border rounded-xl p-4 shadow-sm space-y-4 w-full min-w-0">
      <h2 class="text-base font-semibold">{$t("moonGuard.policy.banTitle")}</h2>
      <div class="flex items-center justify-between gap-3">
        <Label class="flex flex-col gap-0.5 min-w-0">
          <span>{$t("moonGuard.policy.banEnabled")}</span>
          <span class="text-xs font-normal text-muted-foreground">
            {$t("moonGuard.policy.banEnabledDesc")}
          </span>
        </Label>
        <Switch
          checked={banEnabled}
          on:checkedChange={(e) => (banEnabled = e.detail)}
          disabled={savingBan || loadingPolicy}
        />
      </div>
      <div class="grid gap-1.5">
        <Label>{$t("moonGuard.policy.banDuration")}</Label>
        <Input
          type="number"
          min="0.1"
          step="any"
          bind:value={banDurationHours}
          disabled={savingBan || loadingPolicy}
          class="font-mono"
        />
      </div>
      <div class="flex justify-end">
        <Button size="sm" disabled={savingBan || loadingPolicy} on:click={handleSaveBanPolicy}>
          {#if savingBan}
            <Loader2 class="h-4 w-4 animate-spin mr-1.5" />
          {/if}
          {$t("common.save")}
        </Button>
      </div>
    </div>

    <!-- Traffic Threshold Policy -->
    <div class="bg-card text-card-foreground border rounded-xl p-4 shadow-sm space-y-4 w-full min-w-0">
      <h2 class="text-base font-semibold">{$t("moonGuard.policy.trafficTitle")}</h2>
      <div class="grid grid-cols-1 gap-3">
        <div class="grid gap-1.5">
          <Label>{$t("moonGuard.policy.rateThreshold")}</Label>
          <Input
            type="number"
            min="0.1"
            step="any"
            bind:value={rateMbPerSec}
            disabled={savingThreshold || loadingPolicy}
            class="font-mono"
          />
        </div>
        <div class="grid gap-1.5">
          <Label>{$t("moonGuard.policy.hourlyThreshold")}</Label>
          <Input
            type="number"
            min="1"
            step="any"
            bind:value={hourlyMb}
            disabled={savingThreshold || loadingPolicy}
            class="font-mono"
          />
        </div>
      </div>
      <div class="flex justify-end">
        <Button
          size="sm"
          disabled={savingThreshold || loadingPolicy}
          on:click={handleSaveThreshold}
        >
          {#if savingThreshold}
            <Loader2 class="h-4 w-4 animate-spin mr-1.5" />
          {/if}
          {$t("common.save")}
        </Button>
      </div>
    </div>

    <!-- Notification Test -->
    <div class="bg-card text-card-foreground border rounded-xl p-4 shadow-sm space-y-3 w-full min-w-0">
      <div>
        <h2 class="text-base font-semibold">{$t("moonGuard.notifyTest.title")}</h2>
        <p class="text-xs text-muted-foreground mt-0.5">
          {$t("moonGuard.notifyTest.desc")}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={testingNotify !== null}
          on:click={() => handleTestNotify("notify")}
        >
          {#if testingNotify === "notify"}
            <Loader2 class="h-4 w-4 animate-spin mr-1.5" />
          {:else}
            <Bell class="h-4 w-4 mr-1.5" />
          {/if}
          {$t("moonGuard.notifyTest.sendNotify")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={testingNotify !== null}
          on:click={() => handleTestNotify("card")}
        >
          {#if testingNotify === "card"}
            <Loader2 class="h-4 w-4 animate-spin mr-1.5" />
          {:else}
            <CreditCard class="h-4 w-4 mr-1.5" />
          {/if}
          {$t("moonGuard.notifyTest.sendCard")}
        </Button>
      </div>
    </div>

    <!-- Collapsible Monitor Logs (default collapsed, FlowRulesEditor style) -->
    <div class="bg-card text-card-foreground border rounded-xl shadow-sm overflow-hidden w-full min-w-0">
      <button
        type="button"
        class="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-muted/40 transition-colors"
        on:click={toggleLogs}
      >
        <div class="flex items-center gap-2 min-w-0 flex-wrap">
          <ScrollText class="h-4 w-4 text-primary shrink-0" />
          <span class="font-semibold text-base">{$t("moonGuard.logs.title")}</span>
          {#if logsLoaded}
            <span
              class="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono"
            >
              {$t("moonGuard.logs.loadedCount", { values: { count: logs.length } })}
            </span>
          {/if}
        </div>
        {#if logsExpanded}
          <ChevronUp class="h-4 w-4 text-muted-foreground shrink-0" />
        {:else}
          <ChevronDown class="h-4 w-4 text-muted-foreground shrink-0" />
        {/if}
      </button>

      {#if logsExpanded}
        <div class="border-t p-4 space-y-3 min-w-0">
          <p class="text-xs text-muted-foreground">
            {$t("moonGuard.logs.desc")}
          </p>
          <div class="flex items-center justify-between gap-2">
            <div class="w-32 shrink-0">
              <Select
                options={logLineOptions}
                value={logLines}
                ariaLabel={$t("moonGuard.logs.title")}
                disabled={logsLoading}
                on:change={handleLogLinesChange}
              />
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <Button
                variant="outline"
                size="icon"
                class="h-9 w-9"
                disabled={logs.length === 0}
                title={$t("common.copy")}
                aria-label={$t("common.copy")}
                on:click={handleCopyLogs}
              >
                <Copy class="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                class="h-9 w-9"
                disabled={logsLoading}
                on:click={() => fetchLogs()}
              >
                <RefreshCw class={cn("h-4 w-4", logsLoading && "animate-spin")} />
              </Button>
            </div>
          </div>

          {#if logsLoading && !logsLoaded}
            <div class="flex items-center justify-center py-6 text-muted-foreground gap-2 text-xs">
              <Loader2 class="h-4 w-4 animate-spin" />
              <span>{$t("common.loading")}</span>
            </div>
          {:else if logsError}
            <div class="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-lg p-3 break-words">
              {logsError}
            </div>
          {:else if logs.length === 0}
            <div class="text-xs text-muted-foreground border border-dashed rounded-lg p-4 text-center">
              {$t("moonGuard.logs.empty")}
            </div>
          {:else}
            <pre
              class="w-full min-w-0 max-h-80 overflow-auto rounded-lg bg-muted/60 border p-3 text-[11px] leading-relaxed font-mono whitespace-pre"
            >{logs.join("\n")}</pre>
          {/if}
        </div>
      {/if}
    </div>

    <!-- Connection Settings -->
    {#key server.id}
      <MoonGuardForm
        initial={server}
        mode="edit"
        closable={false}
        saving={savingServer}
        on:submit={handleSaveServer}
      />
    {/key}

    <!-- Danger Zone -->
    <div class="border border-destructive/30 bg-destructive/5 rounded-xl p-4 space-y-3 w-full min-w-0">
      <div>
        <h2 class="text-sm font-semibold text-destructive">
          {$t("moonGuard.dangerZone.title")}
        </h2>
        <p class="text-xs text-muted-foreground mt-0.5">
          {$t("moonGuard.dangerZone.deleteDesc")}
        </p>
      </div>
      <Button
        variant="destructive"
        size="sm"
        class="w-full"
        on:click={handleDeleteServer}
      >
        <Trash2 class="h-4 w-4 mr-1.5" />
        {$t("moonGuard.dangerZone.deleteServer")}
      </Button>
    </div>
  {/if}
</div>
