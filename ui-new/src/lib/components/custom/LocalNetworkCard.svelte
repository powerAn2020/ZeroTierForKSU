<script lang="ts">
  import { t } from "svelte-i18n";
  import { Settings, Trash2, Link2, Unlink, Loader2 } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import NetworkTypeBadge from "@/lib/components/custom/NetworkTypeBadge.svelte";
  import { cn } from "@/lib/utils";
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

  $: networkStatus = "status" in network ? network.status : "";
  $: indicatorClass = paused
    ? "bg-muted-foreground/40"
    : statusColors[networkStatus] || "bg-gray-400";
  $: indicatorTitle = paused ? $t("local.paused") : networkStatus;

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
    "rounded-xl border bg-card text-card-foreground shadow-sm overflow-hidden transition-colors",
    !paused && "cursor-pointer hover:border-primary/50",
    paused && "opacity-70 bg-muted/30",
  )}
  on:click={handleCardClick}
  role={!paused ? "button" : undefined}
  tabindex={!paused ? 0 : undefined}
  on:keydown={handleCardKeydown}
>
  <div class="p-4 flex flex-row items-center gap-4">
    <!-- Status Indicator -->
    <div
      class={cn("w-1.5 self-stretch rounded-full shrink-0", indicatorClass)}
      title={indicatorTitle}
    ></div>

    <div class="flex-1 min-w-0 grid gap-1">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <h3 class="font-semibold truncate text-base">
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
        <NetworkTypeBadge type={network.type} class="shrink-0" />
      </div>
      <div class="text-xs text-muted-foreground flex flex-col gap-0.5">
        <span class="font-mono">{network.id}</span>
        <span>{network.assignedAddresses?.join(", ") || $t("local.noIp")}</span>
        {#if !paused && networkStatus}
          <span>{networkStatus}</span>
        {/if}
      </div>
    </div>
  </div>

  <div
    class="bg-muted/30 px-4 py-2 flex justify-end gap-2 border-t"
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
