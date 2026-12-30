<script lang="ts">
  import { t } from "svelte-i18n";
  import {
    cn,
    formatAddress,
    formatLatency,
    formatRelativeTime,
  } from "@/lib/utils";
  import type { LocalPeer } from "@/types/zerotier";

  export let id: string;
  export let role: LocalPeer["role"] = "MOON";
  export let version = "";
  export let latency = -1;
  export let paths: LocalPeer["paths"] = [];
  export let memberName = "";
  export let paused = false;
  export let pausedHint = "";
  export let showPreferred = false;
</script>

<div
  class={cn(
    "bg-card text-card-foreground border rounded-xl p-4 shadow-sm flex flex-col gap-2 transition-colors",
    paused && "opacity-70 bg-muted/30",
  )}
>
  <div class="flex justify-between items-start gap-2">
    <div class="flex items-center gap-2 min-w-0 flex-wrap">
      <span class="font-mono font-bold text-lg">{id}</span>
      {#if memberName}
        <span class="text-sm font-bold text-muted-foreground mr-1">
          ({memberName})
        </span>
      {/if}
      <span
        class={cn(
          "text-[10px] px-1.5 py-0.5 rounded font-bold uppercase",
          role === "PLANET"
            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
            : role === "MOON"
              ? "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
              : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
        )}
      >
        {role}
      </span>
      {#if paused}
        <span
          class="text-[10px] px-1.5 py-0.5 rounded font-medium bg-muted text-muted-foreground"
        >
          {$t("moons.paused")}
        </span>
      {/if}
    </div>
    {#if version}
      <div class="text-xs text-muted-foreground shrink-0">
        {version}
      </div>
    {/if}
  </div>

  <!-- Paths -->
  <div class="text-sm space-y-1 mt-2">
    {#if paused}
      {#if pausedHint}
        <div class="text-xs text-muted-foreground italic">
          {pausedHint}
        </div>
      {/if}
    {:else if paths.length > 0}
      {#each paths as path}
        <div class="flex justify-between items-center text-xs">
          <span
            class="font-mono text-muted-foreground truncate"
            title={path.address}
          >
            {formatAddress(path.address)}
          </span>
          <div class="flex items-center gap-2 shrink-0 ml-2">
            {#if path.active}
              <span class="text-green-500 font-bold">{$t("peers.active")}</span>
            {/if}
            {#if showPreferred && path.preferred}
              <span class="text-blue-500 font-bold">{$t("moons.pref")}</span>
            {/if}
            <span class="font-mono text-[10px] opacity-70 whitespace-nowrap">
              {formatRelativeTime(path.lastReceive, $t)}
            </span>
          </div>
        </div>
      {/each}
    {:else}
      <div class="text-xs text-muted-foreground italic">
        {$t("peers.noPaths")}
      </div>
    {/if}
  </div>

  <div
    class={cn(
      "flex items-center mt-2 pt-2 border-t border-dashed",
      $$slots.actions ? "justify-between gap-2" : "justify-end",
    )}
  >
    {#if !paused}
      <span class="text-xs font-mono text-muted-foreground">
        {$t("peers.latency")}: {formatLatency(latency)}
      </span>
    {:else}
      <span></span>
    {/if}
    {#if $$slots.actions}
      <div class="flex items-center gap-1">
        <slot name="actions" />
      </div>
    {/if}
  </div>
</div>
