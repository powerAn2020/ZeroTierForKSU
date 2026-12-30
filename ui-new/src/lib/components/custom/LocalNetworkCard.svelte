<script lang="ts">
  import { t } from "svelte-i18n";
  import { Settings, Trash2, Link2, Unlink, Loader2 } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import NetworkTypeBadge from "@/lib/components/custom/NetworkTypeBadge.svelte";
  import { cn, copyToClipboard } from "@/lib/utils";
  import { toast } from "@/stores/toast";
  import type { LocalNetwork, PausedNetwork } from "@/types/zerotier";
  import { createEventDispatcher } from "svelte";

  export let network: LocalNetwork | PausedNetwork;
  export let paused = false;
  export let busy = false;

  const dispatch = createEventDispatcher<{
    click: string;
    settings: string;
    pause: string;
    resume: string;
    delete: string;
  }>();

  const statusColors: Record<string, string> = {
    OK: "bg-green-500",
    ACCESS_DENIED: "bg-red-500",
    REQUESTING_CONFIGURATION: "bg-blue-500 animate-pulse",
    NOT_FOUND: "bg-yellow-500",
    PORT_ERROR: "bg-red-700",
    CLIENT_TOO_OLD: "bg-orange-500",
    AUTHENTICATION_REQUIRED: "bg-purple-500",
  };

  let expandedIps = false;

  $: networkStatus = "status" in network ? network.status : "";
  $: indicatorClass = paused
    ? "bg-muted-foreground/40"
    : statusColors[networkStatus] || "bg-gray-400";
  $: indicatorTitle = paused ? $t("local.paused") : networkStatus;
  $: addresses = network.assignedAddresses || [];
  $: hiddenAddressCount = Math.max(0, addresses.length - 2);
  $: visibleAddresses = expandedIps ? addresses : addresses.slice(0, 2);

  async function handleCopy(text: string) {
    const ok = await copyToClipboard(text);
    if (ok) toast.success($t("common.copied"));
    else toast.error($t("common.copyFailed"));
  }

  function handleCardClick() {
    if (!paused) dispatch("click", network.id);
  }

  function handleCardKeydown(e: KeyboardEvent) {
    if (!paused && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      dispatch("click", network.id);
    }
  }
</script>

<div
  class={cn(
    "group w-full text-left rounded-xl border bg-card text-card-foreground shadow-sm p-4 flex flex-col gap-2 relative transition-colors",
    !paused &&
      "cursor-pointer hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
    paused && "opacity-70 bg-muted/30",
  )}
  on:click={handleCardClick}
  role={!paused ? "button" : undefined}
  tabindex={!paused ? 0 : undefined}
  on:keydown={handleCardKeydown}
>
  <div class="flex justify-between items-start w-full gap-2">
    <div class="min-w-0">
      <div class="flex items-center gap-2 min-w-0">
        <h3 class="font-semibold truncate">
          {network.name || network.id}
        </h3>
        {#if paused}
          <span
            class="text-[10px] px-1.5 py-0.5 rounded font-medium bg-muted text-muted-foreground shrink-0"
          >
            {$t("local.paused")}
          </span>
        {/if}
      </div>
      <div class="text-xs font-mono text-muted-foreground">
        {network.id}
      </div>
    </div>
    <div class="flex items-center gap-1 shrink-0">
      <NetworkTypeBadge type={network.type} />
    </div>
  </div>

  <!-- Assigned IPs -->
  <div class="flex flex-wrap gap-1 mt-2 w-full">
    {#if addresses.length > 0}
      {#each visibleAddresses as ip}
        <button
          type="button"
          class="text-[10px] bg-secondary/50 px-1.5 py-0.5 rounded-md text-secondary-foreground font-mono max-w-full overflow-x-auto no-scrollbar whitespace-nowrap text-left active:opacity-70"
          title={ip}
          on:click|stopPropagation={() => handleCopy(ip)}
        >
          {ip}
        </button>
      {/each}
      {#if hiddenAddressCount > 0}
        <button
          type="button"
          class="text-[10px] bg-primary/10 px-1.5 py-0.5 rounded-md text-primary font-medium whitespace-nowrap active:opacity-70"
          on:click|stopPropagation={() => (expandedIps = !expandedIps)}
        >
          {expandedIps
            ? $t("common.collapse")
            : $t("common.expandMore", { values: { count: hiddenAddressCount } })}
        </button>
      {/if}
    {:else}
      <div
        class="text-[10px] bg-secondary/50 px-1.5 py-0.5 rounded-md text-muted-foreground"
      >
        {$t("local.noIp")}
      </div>
    {/if}
  </div>

  <div class="flex justify-between items-end mt-2 w-full gap-2">
    <div class="text-xs text-muted-foreground flex items-center gap-1.5 min-w-0">
      <span
        class={cn("w-2 h-2 rounded-full shrink-0", indicatorClass)}
        title={indicatorTitle}
      ></span>
      <span class="font-mono truncate">
        {paused ? $t("local.paused") : networkStatus}
      </span>
    </div>

    <div
      class="flex gap-1 shrink-0"
      on:click|stopPropagation={() => {}}
      role="presentation"
    >
      <Button
        variant="ghost"
        size="icon"
        class="h-8 w-8 text-muted-foreground hover:text-foreground"
        disabled={paused || busy}
        title={$t("localSettings.title")}
        aria-label={$t("localSettings.title")}
        on:click={(e) => {
          e.stopPropagation();
          dispatch("settings", network.id);
        }}
      >
        <Settings class="h-4 w-4" />
      </Button>

      {#if paused}
        <Button
          variant="ghost"
          size="icon"
          class="h-8 w-8 text-primary hover:bg-primary/10"
          disabled={busy}
          title={$t("local.actions.resume")}
          aria-label={$t("local.actions.resume")}
          on:click={(e) => {
            e.stopPropagation();
            dispatch("resume", network.id);
          }}
        >
          {#if busy}
            <Loader2 class="h-4 w-4 animate-spin" />
          {:else}
            <Link2 class="h-4 w-4" />
          {/if}
        </Button>
      {:else}
        <Button
          variant="ghost"
          size="icon"
          class="h-8 w-8 text-muted-foreground hover:text-foreground"
          disabled={busy}
          title={$t("local.actions.pause")}
          aria-label={$t("local.actions.pause")}
          on:click={(e) => {
            e.stopPropagation();
            dispatch("pause", network.id);
          }}
        >
          {#if busy}
            <Loader2 class="h-4 w-4 animate-spin" />
          {:else}
            <Unlink class="h-4 w-4" />
          {/if}
        </Button>
      {/if}

      <Button
        variant="ghost"
        size="icon"
        class="h-8 w-8 text-destructive hover:bg-destructive/10"
        disabled={busy}
        title={$t("local.actions.delete")}
        aria-label={$t("local.actions.delete")}
        on:click={(e) => {
          e.stopPropagation();
          dispatch("delete", network.id);
        }}
      >
        <Trash2 class="h-4 w-4" />
      </Button>
    </div>
  </div>
</div>
