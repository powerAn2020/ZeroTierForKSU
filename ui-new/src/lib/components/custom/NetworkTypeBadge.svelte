<script lang="ts">
  import { t } from "svelte-i18n";
  import { Lock, Unlock } from "lucide-svelte";
  import { cn } from "@/lib/utils";

  export let type: string = "";
  let className: string | undefined = undefined;
  export { className as class };

  $: normalizedType = (type || "").trim().toUpperCase();
  $: isPrivate = normalizedType === "PRIVATE";
  $: isPublic = normalizedType === "PUBLIC";
</script>

{#if normalizedType}
  <div
    class={cn(
      "px-2 py-0.5 rounded text-[10px] font-bold uppercase inline-flex items-center gap-1 whitespace-nowrap",
      isPrivate
        ? "bg-primary/10 text-primary"
        : isPublic
          ? "bg-green-500/10 text-green-600"
          : "bg-secondary text-secondary-foreground",
      className,
    )}
  >
    {#if isPrivate}
      <Lock class="h-3 w-3 shrink-0" /> {$t("common.networkType.private")}
    {:else if isPublic}
      <Unlock class="h-3 w-3 shrink-0" /> {$t("common.networkType.public")}
    {:else}
      {type}
    {/if}
  </div>
{/if}
