<script lang="ts">
  import { onMount } from "svelte";
  import { pop } from "@/lib/router";
  import { t } from "svelte-i18n";
  import { ArrowLeft, Globe, Zap, Cpu } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import PeerCard from "@/lib/components/custom/PeerCard.svelte";
  import { LocalApi } from "@/api/local";
  import { memberCache } from "@/stores/memberCache";
  import type { LocalPeer } from "@/types/zerotier";
  import { cn, afterNextPaint } from "@/lib/utils";

  export let params: { id: string } = { id: "" };

  let peers: LocalPeer[] = [];
  let loading = true;

  onMount(() => {
    return afterNextPaint(() => {
      void (async () => {
        try {
          peers = await LocalApi.getPeers();
        } catch (e) {
          console.error("Failed to load peers", e);
        } finally {
          loading = false;
        }
      })();
    });
  });

  $: groupedPeers = {
    PLANET: peers.filter((p) => p.role === "PLANET"),
    MOON: peers.filter((p) => p.role === "MOON"),
    LEAF: peers.filter((p) => p.role === "LEAF"),
  };

  type PeerRole = "PLANET" | "MOON" | "LEAF";

  // We need to reactively update sections when language changes
  $: sections = [
    {
      key: "PLANET" as PeerRole,
      label: $t("peers.sections.planet"),
      color: "text-blue-500",
    },
    {
      key: "MOON" as PeerRole,
      label: $t("peers.sections.moon"),
      color: "text-purple-500",
    },
    {
      key: "LEAF" as PeerRole,
      label: $t("peers.sections.leaf"),
      color: "text-green-500",
    },
  ];
</script>

<div class="space-y-6 pb-20">
  <!-- Header -->
  <div
    class="sticky top-0 z-50 bg-background/95 flex items-center gap-4 p-4 border-b"
  >
    <Button variant="ghost" size="icon" on:click={() => pop()}>
      <ArrowLeft class="h-6 w-6" />
    </Button>
    <div>
      <h1 class="text-xl font-bold tracking-tight">{$t("peers.title")}</h1>
      <p class="text-xs text-muted-foreground font-mono">{params.id}</p>
    </div>
  </div>

  <div class="px-4 pb-4">
    {#if loading}
      <div class="text-center py-10 text-muted-foreground">
        {$t("peers.loading")}
      </div>
    {:else if peers.length === 0}
      <div class="text-center py-10 text-muted-foreground">
        {$t("peers.none")}
      </div>
    {:else}
      <div class="space-y-6">
        {#each sections as section}
          {#if groupedPeers[section.key] && groupedPeers[section.key].length > 0}
            <div class="space-y-3">
              <h3
                class={cn(
                  "text-sm font-bold uppercase tracking-wider px-1 flex items-center gap-2",
                  section.color,
                )}
              >
                {section.label}
                <span
                  class="bg-secondary text-secondary-foreground text-[10px] px-1.5 py-0.5 rounded-full"
                >
                  {groupedPeers[section.key].length}
                </span>
              </h3>
              <div class="grid grid-cols-1 gap-3">
                {#each groupedPeers[section.key] as peer (peer.id)}
                  <PeerCard
                    id={peer.id}
                    role={peer.role}
                    version={peer.version}
                    latency={peer.latency}
                    paths={peer.paths}
                    memberName={$memberCache[peer.id] || ""}
                  />
                {/each}
              </div>
            </div>
          {/if}
        {/each}
      </div>
    {/if}
  </div>
</div>
