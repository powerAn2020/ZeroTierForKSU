<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import { t } from "svelte-i18n";
  import { Plus, Loader2 } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import Input from "@/lib/components/ui/input/Input.svelte";
  import { LocalApi, isServiceNotRunningError } from "@/api/local";
  import { appStore } from "@/stores/app";
  import { zerotierStore } from "@/stores/zerotier";
  import { toast } from "@/stores/toast";
  import { formatApiError } from "@/lib/utils";

  const MOON_ID_REGEX = /^[0-9a-fA-F]{10}$/;

  export let closable = true;

  const dispatch = createEventDispatcher<{
    joined: string;
    close: void;
  }>();

  let joinMoonId = "";
  let isJoining = false;

  $: normalizedMoonId = joinMoonId.trim().toLowerCase();
  $: isValidMoonId = MOON_ID_REGEX.test(normalizedMoonId);

  async function handleJoinMoon() {
    if (!isValidMoonId || isJoining) return;
    const targetId = normalizedMoonId;
    isJoining = true;
    try {
      await LocalApi.joinMoon(targetId);
      toast.success($t("moons.orbitSuccess", { values: { id: targetId } }));
      joinMoonId = "";
      await zerotierStore.loadPeers();
      dispatch("joined", targetId);
    } catch (e: any) {
      if (isServiceNotRunningError(e)) appStore.setServiceStatus(false);
      console.error("Moon join failed", e);
      toast.error(
        $t("moons.orbitFailed", { values: { error: formatApiError(e, $t) } }),
      );
    } finally {
      isJoining = false;
    }
  }
</script>

<form
  class="flex gap-2 animate-in slide-in-from-top-2 fade-in"
  on:submit|preventDefault={handleJoinMoon}
>
  <Input
    placeholder={$t("local.moonId")}
    maxlength={10}
    bind:value={joinMoonId}
    disabled={isJoining}
    class="font-mono uppercase transition-all"
  />
  <Button type="submit" disabled={isJoining || !isValidMoonId}>
    {#if isJoining}
      <Loader2 class="h-4 w-4 animate-spin" />
    {:else}
      {$t("local.orbit")}
    {/if}
  </Button>
  {#if closable}
    <Button
      type="button"
      variant="ghost"
      size="icon"
      disabled={isJoining}
      on:click={() => dispatch("close")}
    >
      <Plus class="h-4 w-4 rotate-45" />
    </Button>
  {/if}
</form>
