<script lang="ts">
  import { onMount } from "svelte";
  import { pop } from "@/lib/router";
  import { t } from "svelte-i18n";
  import {
    ArrowLeft,
    Moon,
    Trash2,
    Plus,
    RefreshCw,
    Link2,
    Unlink,
    Loader2,
  } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import PeerCard from "@/lib/components/custom/PeerCard.svelte";
  import MoonJoinForm from "@/lib/components/custom/MoonJoinForm.svelte";
  import { zerotierStore } from "@/stores/zerotier";
  import { toast } from "@/stores/toast";
  import { confirm as confirmStore } from "@/stores/confirm";
  import { cn, afterNextPaint, formatApiError } from "@/lib/utils";
  import type { LocalPeer, PausedMoon } from "@/types/zerotier";

  let showMoonInput = false;
  let busyMoonIds = new Set<string>();

  $: moons = $zerotierStore.peers.filter((p) => p.role === "MOON");

  function setMoonBusy(id: string, busy: boolean) {
    if (busy) busyMoonIds.add(id);
    else busyMoonIds.delete(id);
    busyMoonIds = busyMoonIds;
  }

  onMount(() => {
    return afterNextPaint(() => {
      zerotierStore.loadPeers();
    });
  });

  function handlePause(moon: LocalPeer) {
    confirmStore.open({
      title: $t("moons.pause.title"),
      message: $t("moons.pause.message", { values: { id: moon.id } }),
      confirmText: $t("moons.pause.confirm"),
      onConfirm: async () => {
        setMoonBusy(moon.id, true);
        try {
          await zerotierStore.pauseMoon(moon);
          toast.success($t("moons.pauseSuccess", { values: { id: moon.id } }));
        } catch (e: any) {
          toast.error(
            $t("moons.pauseFailed", { values: { error: formatApiError(e, $t) } }),
          );
        } finally {
          setMoonBusy(moon.id, false);
        }
      },
    });
  }

  async function handleResume(paused: PausedMoon) {
    if (busyMoonIds.has(paused.id)) return;
    setMoonBusy(paused.id, true);
    try {
      await zerotierStore.resumeMoon(paused);
      toast.success($t("moons.resumeSuccess", { values: { id: paused.id } }));
    } catch (e: any) {
      toast.error(
        $t("moons.resumeFailed", { values: { error: formatApiError(e, $t) } }),
      );
    } finally {
      setMoonBusy(paused.id, false);
    }
  }

  function handleDelete(moonId: string, isPaused: boolean) {
    confirmStore.open({
      title: $t("moons.delete.title"),
      message: isPaused
        ? $t("moons.delete.pausedMessage", { values: { id: moonId } })
        : $t("moons.delete.message", { values: { id: moonId } }),
      confirmText: $t("moons.delete.confirm"),
      variant: "destructive",
      onConfirm: async () => {
        setMoonBusy(moonId, true);
        try {
          await zerotierStore.deleteMoon(moonId, isPaused);
          toast.success($t("moons.deleteSuccess", { values: { id: moonId } }));
        } catch (e: any) {
          toast.error(
            $t("moons.deleteFailed", { values: { error: formatApiError(e, $t) } }),
          );
        } finally {
          setMoonBusy(moonId, false);
        }
      },
    });
  }
</script>

<div class="p-4 space-y-4 pb-24">
  <div
    class="sticky top-0 z-50 bg-background/95 py-4 -mt-4 -mx-4 px-4 border-b mb-6 flex items-center justify-between gap-2"
  >
    <div class="flex items-center gap-2">
      <Button variant="ghost" size="icon" on:click={() => pop()}>
        <ArrowLeft class="h-6 w-6" />
      </Button>
      <h1 class="text-2xl font-bold tracking-tight">{$t("moons.title")}</h1>
    </div>
    <Button
      variant="outline"
      size="icon"
      on:click={() => zerotierStore.loadPeers()}
      disabled={$zerotierStore.loading}
    >
      <RefreshCw
        class={cn("h-4 w-4", $zerotierStore.loading && "animate-spin")}
      />
    </Button>
  </div>

  {#if showMoonInput}
    <MoonJoinForm
      on:joined={() => (showMoonInput = false)}
      on:close={() => (showMoonInput = false)}
    />
  {/if}

  {#if moons.length === 0 && $zerotierStore.pausedMoons.length === 0}
    <div
      class="text-center py-12 text-muted-foreground border-2 border-dashed rounded-xl flex flex-col items-center gap-2"
    >
      <Moon class="h-10 w-10 opacity-20" />
      <span>{$t("moons.noMoons")}</span>
    </div>
  {:else}
    <div class="grid grid-cols-1 gap-3">
      {#each moons as moon (moon.id)}
        {@const busy = busyMoonIds.has(moon.id)}
        <PeerCard
          id={moon.id}
          role="MOON"
          version={moon.version}
          latency={moon.latency}
          paths={moon.paths}
          showPreferred={true}
        >
          <svelte:fragment slot="actions">
            <Button
              variant="ghost"
              size="icon"
              class="h-8 w-8 text-muted-foreground hover:text-foreground"
              disabled={busy}
              title={$t("moons.actions.pause")}
              aria-label={$t("moons.actions.pause")}
              on:click={() => handlePause(moon)}
            >
              {#if busy}
                <Loader2 class="h-4 w-4 animate-spin" />
              {:else}
                <Unlink class="h-4 w-4" />
              {/if}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              class="h-8 w-8 text-destructive hover:bg-destructive/10"
              disabled={busy}
              title={$t("moons.actions.delete")}
              aria-label={$t("moons.actions.delete")}
              on:click={() => handleDelete(moon.id, false)}
            >
              <Trash2 class="h-4 w-4" />
            </Button>
          </svelte:fragment>
        </PeerCard>
      {/each}

      {#each $zerotierStore.pausedMoons as pausedMoon (pausedMoon.id)}
        {@const busy = busyMoonIds.has(pausedMoon.id)}
        <PeerCard
          id={pausedMoon.id}
          role="MOON"
          version={pausedMoon.version || ""}
          paused={true}
          pausedHint={$t("moons.pausedHint")}
        >
          <svelte:fragment slot="actions">
            <Button
              variant="ghost"
              size="icon"
              class="h-8 w-8 text-primary hover:bg-primary/10"
              disabled={busy}
              title={$t("moons.actions.resume")}
              aria-label={$t("moons.actions.resume")}
              on:click={() => handleResume(pausedMoon)}
            >
              {#if busy}
                <Loader2 class="h-4 w-4 animate-spin" />
              {:else}
                <Link2 class="h-4 w-4" />
              {/if}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              class="h-8 w-8 text-destructive hover:bg-destructive/10"
              disabled={busy}
              title={$t("moons.actions.delete")}
              aria-label={$t("moons.actions.delete")}
              on:click={() => handleDelete(pausedMoon.id, true)}
            >
              <Trash2 class="h-4 w-4" />
            </Button>
          </svelte:fragment>
        </PeerCard>
      {/each}
    </div>
  {/if}

  <!-- FAB -->
  <Button
    class={cn(
      "fixed bottom-20 right-4 h-14 w-14 rounded-full shadow-xl z-40 transition-transform active:scale-90",
      showMoonInput && "rotate-45",
    )}
    on:click={() => (showMoonInput = !showMoonInput)}
  >
    <Plus class="h-6 w-6" />
  </Button>
</div>
