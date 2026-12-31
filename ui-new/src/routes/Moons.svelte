<script lang="ts">
  import { onMount } from "svelte";
  import { pop, push } from "@/lib/router";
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
    Shield,
    ShieldCheck,
    ShieldPlus,
  } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import PeerCard from "@/lib/components/custom/PeerCard.svelte";
  import MoonJoinForm from "@/lib/components/custom/MoonJoinForm.svelte";
  import MoonGuardForm from "@/lib/components/custom/MoonGuardForm.svelte";
  import { zerotierStore } from "@/stores/zerotier";
  import { moonGuardStore } from "@/stores/moonGuard";
  import { toast } from "@/stores/toast";
  import { confirm as confirmStore } from "@/stores/confirm";
  import { cn, afterNextPaint, formatApiError } from "@/lib/utils";
  import type { LocalPeer, MoonGuardServer, PausedMoon } from "@/types/zerotier";

  let showMoonInput = false;
  let showGuardForm = false;
  let savingGuard = false;
  let guardFormKey = 0;
  let guardFormInitial: Partial<MoonGuardServer> = {};
  let busyMoonIds = new Set<string>();

  $: moons = $zerotierStore.peers.filter((p) => p.role === "MOON");
  $: localMoonIdSet = new Set([
    ...moons.map((m) => m.id.toLowerCase()),
    ...$zerotierStore.pausedMoons.map((m) => m.id.toLowerCase()),
  ]);
  $: guardByMoonId = $moonGuardStore.servers.reduce<Record<string, MoonGuardServer>>(
    (acc, srv) => {
      const key = srv.moonId?.trim().toLowerCase();
      if (key && !acc[key]) acc[key] = srv;
      return acc;
    },
    {},
  );
  $: unboundGuards = $moonGuardStore.servers.filter((srv) => {
    const key = srv.moonId?.trim().toLowerCase();
    return !key || !localMoonIdSet.has(key);
  });

  function setMoonBusy(id: string, busy: boolean) {
    if (busy) busyMoonIds.add(id);
    else busyMoonIds.delete(id);
    busyMoonIds = busyMoonIds;
  }

  function openGuardForm(initial: Partial<MoonGuardServer> = {}) {
    guardFormInitial = initial;
    guardFormKey += 1;
    showGuardForm = true;
    showMoonInput = false;
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function toggleHeaderGuardForm() {
    if (showGuardForm) {
      showGuardForm = false;
    } else {
      openGuardForm({});
    }
  }

  async function handleAddGuard(e: CustomEvent<Omit<MoonGuardServer, "id" | "createdAt">>) {
    savingGuard = true;
    try {
      await moonGuardStore.addServer(e.detail);
      showGuardForm = false;
      toast.success($t("moonGuard.form.saved"));
    } catch (err: any) {
      toast.error(
        $t("moonGuard.form.saveFailed", { values: { error: formatApiError(err, $t) } }),
      );
    } finally {
      savingGuard = false;
    }
  }

  function handleDeleteGuard(server: MoonGuardServer) {
    confirmStore.open({
      title: $t("moons.deleteGuard.title"),
      message: $t("moons.deleteGuard.message", { values: { name: server.name } }),
      confirmText: $t("moons.deleteGuard.confirm"),
      variant: "destructive",
      onConfirm: async () => {
        try {
          await moonGuardStore.deleteServer(server.id);
          toast.success($t("moonGuard.form.deleted"));
        } catch (err: any) {
          toast.error(
            $t("moonGuard.form.deleteFailed", { values: { error: formatApiError(err, $t) } }),
          );
        }
      },
    });
  }

  function refreshAll() {
    zerotierStore.loadPeers();
    moonGuardStore.loadServers(true);
  }

  onMount(() => {
    return afterNextPaint(() => {
      zerotierStore.loadPeers();
      moonGuardStore.loadServers();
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
    <div class="flex items-center gap-2 min-w-0">
      <Button variant="ghost" size="icon" on:click={() => pop()}>
        <ArrowLeft class="h-6 w-6" />
      </Button>
      <h1 class="text-2xl font-bold tracking-tight truncate">{$t("moons.title")}</h1>
    </div>
    <div class="flex items-center gap-2 shrink-0">
      <Button
        variant={showGuardForm ? "secondary" : "outline"}
        size="icon"
        title={$t("moons.addGuard")}
        aria-label={$t("moons.addGuard")}
        on:click={toggleHeaderGuardForm}
      >
        <ShieldPlus class="h-4 w-4" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        on:click={refreshAll}
        disabled={$zerotierStore.loading || $moonGuardStore.loading}
      >
        <RefreshCw
          class={cn(
            "h-4 w-4",
            ($zerotierStore.loading || $moonGuardStore.loading) && "animate-spin",
          )}
        />
      </Button>
    </div>
  </div>

  {#if showGuardForm}
    {#key guardFormKey}
      <MoonGuardForm
        initial={guardFormInitial}
        mode="create"
        saving={savingGuard}
        on:submit={handleAddGuard}
        on:close={() => (showGuardForm = false)}
      />
    {/key}
  {/if}

  {#if showMoonInput}
    <MoonJoinForm
      on:joined={() => (showMoonInput = false)}
      on:close={() => (showMoonInput = false)}
    />
  {/if}

  {#if moons.length === 0 && $zerotierStore.pausedMoons.length === 0 && $moonGuardStore.servers.length === 0}
    <div
      class="text-center py-12 text-muted-foreground border-2 border-dashed rounded-xl flex flex-col items-center gap-2"
    >
      <Moon class="h-10 w-10 opacity-20" />
      <span>{$t("moons.noMoons")}</span>
    </div>
  {:else}
    {#if moons.length > 0 || $zerotierStore.pausedMoons.length > 0}
      <div class="grid grid-cols-1 gap-3">
        {#each moons as moon (moon.id)}
          {@const busy = busyMoonIds.has(moon.id)}
          {@const matchedGuard = guardByMoonId[moon.id.toLowerCase()]}
          <PeerCard
            id={moon.id}
            role="MOON"
            version={moon.version}
            latency={moon.latency}
            paths={moon.paths}
            showPreferred={true}
          >
            <svelte:fragment slot="badges">
              {#if matchedGuard}
                <span
                  class="text-[10px] px-1.5 py-0.5 rounded font-bold uppercase bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 inline-flex items-center gap-0.5"
                >
                  <Shield class="h-2.5 w-2.5" />
                  {$t("moons.guardBadge")}
                </span>
              {/if}
            </svelte:fragment>
            <svelte:fragment slot="actions">
              {#if matchedGuard}
                <Button
                  variant="ghost"
                  size="icon"
                  class="h-8 w-8 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                  title={$t("moons.manageGuard")}
                  aria-label={$t("moons.manageGuard")}
                  on:click={() => push(`/moons/guard/${matchedGuard.id}`)}
                >
                  <ShieldCheck class="h-4 w-4" />
                </Button>
              {:else}
                <Button
                  variant="ghost"
                  size="icon"
                  class="h-8 w-8 text-muted-foreground hover:text-foreground"
                  title={$t("moons.bindGuard")}
                  aria-label={$t("moons.bindGuard")}
                  on:click={() =>
                    openGuardForm({ moonId: moon.id, name: `Moon ${moon.id}` })}
                >
                  <ShieldPlus class="h-4 w-4" />
                </Button>
              {/if}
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
          {@const matchedGuard = guardByMoonId[pausedMoon.id.toLowerCase()]}
          <PeerCard
            id={pausedMoon.id}
            role="MOON"
            version={pausedMoon.version || ""}
            paused={true}
            pausedHint={$t("moons.pausedHint")}
          >
            <svelte:fragment slot="badges">
              {#if matchedGuard}
                <span
                  class="text-[10px] px-1.5 py-0.5 rounded font-bold uppercase bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 inline-flex items-center gap-0.5"
                >
                  <Shield class="h-2.5 w-2.5" />
                  {$t("moons.guardBadge")}
                </span>
              {/if}
            </svelte:fragment>
            <svelte:fragment slot="actions">
              {#if matchedGuard}
                <Button
                  variant="ghost"
                  size="icon"
                  class="h-8 w-8 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                  title={$t("moons.manageGuard")}
                  aria-label={$t("moons.manageGuard")}
                  on:click={() => push(`/moons/guard/${matchedGuard.id}`)}
                >
                  <ShieldCheck class="h-4 w-4" />
                </Button>
              {:else}
                <Button
                  variant="ghost"
                  size="icon"
                  class="h-8 w-8 text-muted-foreground hover:text-foreground"
                  title={$t("moons.bindGuard")}
                  aria-label={$t("moons.bindGuard")}
                  on:click={() =>
                    openGuardForm({
                      moonId: pausedMoon.id,
                      name: `Moon ${pausedMoon.id}`,
                    })}
                >
                  <ShieldPlus class="h-4 w-4" />
                </Button>
              {/if}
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

    {#if unboundGuards.length > 0}
      <div class="space-y-3 pt-2">
        <h2
          class="text-sm font-medium text-muted-foreground uppercase tracking-wider"
        >
          {$t("moons.standaloneGuards")}
        </h2>
        <div class="grid grid-cols-1 gap-3">
          {#each unboundGuards as guard (guard.id)}
            <div
              role="button"
              tabindex="0"
              class="w-full min-w-0 text-left rounded-xl border bg-card text-card-foreground shadow-sm p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              on:click={() => push(`/moons/guard/${guard.id}`)}
              on:keydown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  push(`/moons/guard/${guard.id}`);
                }
              }}
            >
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap min-w-0">
                  <ShieldCheck class="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span class="font-semibold text-base truncate">{guard.name}</span>
                  {#if guard.moonId}
                    <span
                      class="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold uppercase bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
                    >
                      {guard.moonId}
                    </span>
                  {/if}
                </div>
                <div class="text-xs font-mono text-muted-foreground truncate">
                  {guard.baseUrl}
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                class="h-8 w-8 shrink-0 text-destructive hover:bg-destructive/10"
                title={$t("moons.actions.delete")}
                aria-label={$t("moons.actions.delete")}
                on:click={(e) => {
                  e.stopPropagation();
                  handleDeleteGuard(guard);
                }}
              >
                <Trash2 class="h-4 w-4" />
              </Button>
            </div>
          {/each}
        </div>
      </div>
    {/if}
  {/if}

  <!-- FAB for quick Orbit -->
  <Button
    class={cn(
      "fixed bottom-20 right-4 h-14 w-14 rounded-full shadow-xl z-40 transition-transform active:scale-90",
      showMoonInput && "rotate-45",
    )}
    on:click={() => {
      showMoonInput = !showMoonInput;
      if (showMoonInput) showGuardForm = false;
    }}
  >
    <Plus class="h-6 w-6" />
  </Button>
</div>
