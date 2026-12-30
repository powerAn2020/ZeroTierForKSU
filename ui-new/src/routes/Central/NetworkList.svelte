<script lang="ts">
  import { onMount } from "svelte";
  import { push } from "@/lib/router";
  import { t } from "svelte-i18n";
  import {
    Plus,
    Trash2,
    ExternalLink,
    Loader2,
    Key,
    Users,
    Settings,
  } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import Input from "@/lib/components/ui/input/Input.svelte";
  import NetworkTypeBadge from "@/lib/components/custom/NetworkTypeBadge.svelte";
  import { zerotierStore } from "@/stores/zerotier";
  import { CentralApi } from "@/api/central";
  import { cn, afterNextPaint, copyToClipboard } from "@/lib/utils";
  import { toast } from "@/stores/toast";
  import { confirm as confirmStore } from "@/stores/confirm";

  let apiTokenInput = "";
  let isSavingToken = false;
  let checkingToken = !$zerotierStore.apiToken;
  let showAddInput = false;
  let newNetworkName = "";
  let readyForList = $zerotierStore.centralNetworks.length > 0;
  let expandedRouteIds = new Set<string>();

  function toggleRoutes(networkId: string) {
    if (expandedRouteIds.has(networkId)) expandedRouteIds.delete(networkId);
    else expandedRouteIds.add(networkId);
    expandedRouteIds = expandedRouteIds;
  }

  async function handleCopy(text: string) {
    const ok = await copyToClipboard(text);
    if (ok) toast.success($t("common.copied"));
    else toast.error($t("common.copyFailed"));
  }

  async function saveToken() {
    if (!apiTokenInput) return;
    isSavingToken = true;
    try {
      await CentralApi.setApiToken(apiTokenInput);
      zerotierStore.setApiToken(apiTokenInput);
      await zerotierStore.loadCentralNetworks();
    } catch (e) {
      console.error(e);
    } finally {
      isSavingToken = false;
    }
  }

  async function createNetwork() {
    if (!newNetworkName) return;
    try {
      await CentralApi.createNetwork(newNetworkName);
      await zerotierStore.loadCentralNetworks();
      showAddInput = false;
      newNetworkName = "";
      toast.success($t("common.success"));
    } catch (e: any) {
      console.error(e);
      toast.error(
        $t("centralList.createFailed", { values: { error: e.message || e } }),
      );
    }
  }

  async function deleteNetwork(id: string) {
    confirmStore.open({
      title: $t("centralList.delete.title"),
      message: $t("centralList.delete.message"),
      confirmText: $t("centralList.delete.confirm"),
      variant: "destructive",
      onConfirm: async () => {
        try {
          await CentralApi.deleteNetwork(id);
          await zerotierStore.loadCentralNetworks();
          toast.success($t("common.success"));
        } catch (e: any) {
          console.error(e);
          toast.error(
            $t("centralList.deleteFailed", { values: { error: e.message || e } }),
          );
        }
      },
    });
  }

  async function refreshCentral() {
    try {
      await zerotierStore.loadCentralNetworks();
    } catch (e: any) {
      toast.error(
        $t("centralList.loadFailed", { values: { error: e?.message || e } }),
      );
    }
  }

  async function checkToken() {
    let token = $zerotierStore.apiToken;

    if (!token) {
      checkingToken = true;
      try {
        token = await CentralApi.getApiToken();
        if (token) {
          zerotierStore.setApiToken(token);
        }
      } finally {
        checkingToken = false;
      }
    } else {
      checkingToken = false;
    }

    if (token) {
      await refreshCentral();
    }
  }

  onMount(() => {
    return afterNextPaint(() => {
      readyForList = true;
      checkToken();
    });
  });
</script>

<div class="p-4 space-y-4 pb-24">
  <div
    class="sticky top-0 z-50 bg-background/95 py-4 -mt-4 -mx-4 px-4 border-b mb-4 flex items-center justify-between"
  >
    <h1 class="text-2xl font-bold tracking-tight">{$t("centralList.title")}</h1>
    {#if $zerotierStore.apiToken}
      <Button
        variant="outline"
        size="icon"
        on:click={refreshCentral}
        disabled={$zerotierStore.centralLoading}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          class={cn(
            "lucide lucide-refresh-cw",
            $zerotierStore.centralLoading && "animate-spin",
          )}
          ><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path
            d="M21 3v5h-5"
          /><path
            d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"
          /><path d="M8 16H3v5" /></svg
        >
      </Button>
    {/if}
  </div>

  <!-- Token Input -->
  {#if checkingToken || (!readyForList && $zerotierStore.centralNetworks.length === 0) || ($zerotierStore.apiToken && $zerotierStore.centralLoading && $zerotierStore.centralNetworks.length === 0)}
    <div
      class="flex flex-col items-center justify-center p-12 text-muted-foreground"
    >
      <Loader2 class="h-8 w-8 animate-spin mb-4" />
      <p>{$t("common.loading")}</p>
    </div>
  {:else if !$zerotierStore.apiToken}
    <div class="border rounded-xl p-6 space-y-4 text-center">
      <div class="flex justify-center mb-2">
        <div class="bg-primary/10 p-3 rounded-full text-primary">
          <Key class="h-6 w-6" />
        </div>
      </div>
      <h2 class="text-lg font-semibold">{$t("centralList.auth.required")}</h2>
      <p class="text-sm text-muted-foreground">
        {$t("centralList.auth.desc")}
      </p>
      <Input
        type="password"
        placeholder={$t("centralList.auth.placeholder")}
        bind:value={apiTokenInput}
      />
      <Button class="w-full" on:click={saveToken} disabled={isSavingToken}>
        {#if isSavingToken}
          {$t("common.saving")}
        {:else}
          {$t("centralList.auth.save")}
        {/if}
      </Button>
      <p class="text-xs text-muted-foreground mt-2">
        {$t("centralList.auth.stored")}
      </p>
    </div>
  {:else}
    <!-- Add Network -->
    {#if showAddInput}
      <div class="flex gap-2 animate-in slide-in-from-top-2 fade-in">
        <Input
          placeholder={$t("centralList.create.placeholder")}
          bind:value={newNetworkName}
        />
        <Button on:click={createNetwork} disabled={!newNetworkName}>
          {$t("centralList.create.button")}
        </Button>
      </div>
    {/if}

    <!-- Network List -->
    {#if $zerotierStore.centralError && $zerotierStore.centralNetworks.length === 0}
      <div
        class="border border-destructive/30 bg-destructive/5 rounded-xl p-6 text-center space-y-3 mb-24"
      >
        <p class="text-sm text-destructive break-words">
          {$t("centralList.loadFailed", {
            values: { error: $zerotierStore.centralError },
          })}
        </p>
        <Button variant="outline" size="sm" on:click={refreshCentral}>
          {$t("common.retry")}
        </Button>
      </div>
    {:else if $zerotierStore.centralNetworks.length === 0}
      <div
        class="border border-dashed rounded-xl p-8 text-center text-sm text-muted-foreground mb-24"
      >
        {$t("centralList.none")}
      </div>
    {:else}
    <div class="grid gap-3 mb-24">
      {#each $zerotierStore.centralNetworks as network (network.id)}
        {@const routes = network.config.routes || []}
        {@const isRoutesExpanded = expandedRouteIds.has(network.id)}
        {@const hiddenRouteCount = Math.max(0, routes.length - 2)}
        {@const visibleRoutes = isRoutesExpanded ? routes : routes.slice(0, 2)}
        <div
          role="button"
          tabindex="0"
          class="group w-full text-left rounded-xl border bg-card text-card-foreground shadow-sm p-4 flex flex-col gap-2 relative transition-colors cursor-pointer hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          on:click={() => push(`/central/${network.id}`)}
          on:keydown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              push(`/central/${network.id}`);
            }
          }}
        >
          <div class="flex justify-between items-start w-full">
            <div>
              <h3 class="font-semibold">
                {network.config.name || network.config.id}
              </h3>
              <div class="text-xs font-mono text-muted-foreground">
                {network.id}
              </div>
            </div>
            <div class="flex items-center gap-1">
              <NetworkTypeBadge
                type={network.config.private ? "PRIVATE" : "PUBLIC"}
              />
            </div>
          </div>

          <!-- Routes Display -->
          {#if routes.length > 0}
            <div class="flex flex-wrap gap-1 mt-2 w-full">
              {#each visibleRoutes as route}
                <button
                  type="button"
                  class="text-[10px] bg-secondary/50 px-1.5 py-0.5 rounded-md text-secondary-foreground font-mono max-w-full overflow-x-auto no-scrollbar whitespace-nowrap text-left active:opacity-70"
                  title={route.via
                    ? `${route.target} via ${route.via}`
                    : route.target}
                  on:click|stopPropagation={() => handleCopy(route.target)}
                >
                  {route.target}
                </button>
              {/each}
              {#if hiddenRouteCount > 0}
                <button
                  type="button"
                  class="text-[10px] bg-primary/10 px-1.5 py-0.5 rounded-md text-primary font-medium whitespace-nowrap active:opacity-70"
                  on:click|stopPropagation={() => toggleRoutes(network.id)}
                >
                  {isRoutesExpanded
                    ? $t("common.collapse")
                    : $t("common.expandMore", {
                        values: { count: hiddenRouteCount },
                      })}
                </button>
              {/if}
            </div>
          {/if}

          <div class="flex justify-between items-end mt-2 w-full">
            <div class="text-xs text-muted-foreground flex gap-3">
              <div>
                <span class="font-bold text-foreground"
                  >{network.onlineMemberCount}</span
                >
                {$t("centralList.stats.online")}
              </div>
              <div>
                <span class="font-bold text-foreground"
                  >{network.authorizedMemberCount}</span
                >
                {$t("centralList.stats.authorized")}
              </div>
              <div>
                <span class="font-bold text-foreground"
                  >{network.totalMemberCount}</span
                >
                {$t("centralList.stats.total")}
              </div>
            </div>

            <div class="flex gap-2">
              <Button
                variant="ghost"
                size="icon"
                class="h-8 w-8 text-muted-foreground hover:text-foreground"
                on:click={(e) => {
                  e.stopPropagation();
                  push(`/central/${network.id}/settings`);
                }}
              >
                <span class="sr-only">{$t("settings.title")}</span>
                <!-- Gear Icon -->
                <Settings class="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="h-8 w-8 text-destructive hover:bg-destructive/10"
                on:click={(e) => {
                  e.stopPropagation();
                  deleteNetwork(network.id);
                }}
              >
                <Trash2 class="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      {/each}
    </div>
    {/if}

    <!-- FAB -->
    <Button
      class="fixed bottom-20 right-4 h-14 w-14 rounded-full shadow-xl z-40 transition-transform active:scale-90"
      on:click={() => (showAddInput = !showAddInput)}
    >
      <Plus class="h-6 w-6" />
    </Button>
  {/if}
</div>
