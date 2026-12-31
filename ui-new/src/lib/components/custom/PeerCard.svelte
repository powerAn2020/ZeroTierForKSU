<script lang="ts">
  import { t } from "svelte-i18n";
  import {
    cn,
    copyToClipboard,
    formatLatency,
    formatRelativeTime,
  } from "@/lib/utils";
  import { toast } from "@/stores/toast";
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

  let expandedPaths = false;

  $: sortedPaths = [...paths].sort((a, b) => {
    const score = (p: LocalPeer["paths"][number]) =>
      (p.preferred ? 2 : 0) + (p.active ? 1 : 0);
    return score(b) - score(a);
  });
  $: hiddenPathCount = Math.max(0, sortedPaths.length - 2);
  $: visiblePaths = expandedPaths ? sortedPaths : sortedPaths.slice(0, 2);

  async function handleCopy(text: string) {
    const ok = await copyToClipboard(text);
    if (ok) toast.success($t("common.copied"));
    else toast.error($t("common.copyFailed"));
  }
</script>

<div
  class={cn(
    "bg-card text-card-foreground border rounded-xl p-4 shadow-sm flex flex-col gap-2 w-full min-w-0 transition-colors",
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
      <slot name="badges" />
    </div>
    {#if version}
      <div class="text-xs text-muted-foreground shrink-0">
        {version}
      </div>
    {/if}
  </div>

  <!-- Paths -->
  <div class="text-sm space-y-1 mt-2 min-w-0">
    {#if paused}
      {#if pausedHint}
        <div class="text-xs text-muted-foreground italic">
          {pausedHint}
        </div>
      {/if}
    {:else if sortedPaths.length > 0}
      {#each visiblePaths as path (path.address)}
        <div class="flex justify-between items-center text-xs gap-2 min-w-0">
          <button
            type="button"
            class="flex-1 min-w-0 overflow-x-auto no-scrollbar whitespace-nowrap text-left font-mono text-muted-foreground active:opacity-70"
            title={path.address}
            on:click|stopPropagation={() => handleCopy(path.address)}
          >
            {path.address}
          </button>
          <div class="flex items-center gap-2 shrink-0">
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
      {#if hiddenPathCount > 0}
        <button
          type="button"
          class="text-[11px] text-primary hover:underline mt-0.5"
          on:click|stopPropagation={() => (expandedPaths = !expandedPaths)}
        >
          {expandedPaths
            ? $t("common.collapse")
            : $t("common.expandMore", { values: { count: hiddenPathCount } })}
        </button>
      {/if}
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
