<script lang="ts">
  import { createEventDispatcher, tick } from "svelte";
  import { t } from "svelte-i18n";
  import {
    ChevronDown,
    CheckCircle2,
    AlertCircle,
    Copy,
    RotateCcw,
    Undo2,
    WrapText,
    Code2,
  } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import { toast } from "@/stores/toast";
  import { cn, copyToClipboard } from "@/lib/utils";
  import {
    DEFAULT_FLOW_RULES,
    FLOW_RULE_TEMPLATES,
    type FlowRulesCompileResult,
  } from "@/lib/flowRules";

  export let value = "";
  export let initialValue = "";
  export let expanded = false;
  export let dirty = false;
  export let compileResult: FlowRulesCompileResult;

  const dispatch = createEventDispatcher<{
    change: { value: string; immediate: boolean };
  }>();

  let wordWrap = false;
  let previewExpanded = false;
  let textareaEl: HTMLTextAreaElement | null = null;

  $: compiledJson = JSON.stringify(
    {
      rules: compileResult.rules,
      capabilities: compileResult.capabilities,
      tags: compileResult.tags,
      capabilitiesByName: compileResult.capabilitiesByName,
      tagsByName: compileResult.tagsByName,
    },
    null,
    2,
  );

  function emitChange(next: string, immediate: boolean) {
    value = next;
    dispatch("change", { value: next, immediate });
  }

  function handleInput(e: Event) {
    const target = e.target as HTMLTextAreaElement;
    emitChange(target.value, false);
  }

  async function handleKeydown(e: KeyboardEvent) {
    if (e.key === "Tab" && textareaEl) {
      e.preventDefault();
      const start = textareaEl.selectionStart ?? value.length;
      const end = textareaEl.selectionEnd ?? value.length;
      const next = value.slice(0, start) + "\t" + value.slice(end);
      emitChange(next, false);
      await tick();
      textareaEl.selectionStart = start + 1;
      textareaEl.selectionEnd = start + 1;
    }
  }

  function applyTemplate(source: string) {
    emitChange(source, true);
  }

  function restoreDefault() {
    emitChange(DEFAULT_FLOW_RULES, true);
  }

  function revertChanges() {
    emitChange(initialValue, true);
  }

  async function copySource() {
    const ok = await copyToClipboard(value);
    if (ok) toast.success($t("common.copied"));
    else toast.error($t("common.copyFailed"));
  }

  async function copyPreview() {
    const ok = await copyToClipboard(compiledJson);
    if (ok) toast.success($t("common.copied"));
    else toast.error($t("common.copyFailed"));
  }
</script>

<div class="bg-card border rounded-lg w-full min-w-0 overflow-hidden">
  <button
    type="button"
    class="w-full min-w-0 flex items-center justify-between gap-2 p-4 text-left hover:bg-muted/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    aria-expanded={expanded}
    on:click={() => (expanded = !expanded)}
  >
    <div class="flex items-center gap-2 min-w-0 flex-wrap">
      <h2 class="text-lg font-semibold whitespace-nowrap">
        {$t("centralSettings.flowRules.title")}
      </h2>
      {#if !compileResult.ok}
        <span
          class="text-[10px] px-1.5 py-0.5 rounded font-medium bg-destructive/15 text-destructive whitespace-nowrap"
        >
          {$t("centralSettings.flowRules.badgeError")}
        </span>
      {:else}
        <span
          class="text-[10px] px-1.5 py-0.5 rounded font-mono bg-secondary text-secondary-foreground whitespace-nowrap"
        >
          {$t("centralSettings.flowRules.badgeSummary", {
            values: {
              rules: compileResult.rules.length,
              caps: compileResult.capabilities.length,
              tags: compileResult.tags.length,
            },
          })}
        </span>
      {/if}
      {#if dirty}
        <span
          class="text-[10px] px-1.5 py-0.5 rounded font-medium bg-amber-500/15 text-amber-700 dark:text-amber-400 whitespace-nowrap"
        >
          {$t("centralSettings.flowRules.modified")}
        </span>
      {/if}
    </div>
    <ChevronDown
      class={cn(
        "h-5 w-5 text-muted-foreground shrink-0 transition-transform duration-200",
        expanded && "rotate-180",
      )}
    />
  </button>

  {#if expanded}
    <div class="border-t p-4 space-y-3 min-w-0">
      <p class="text-xs text-muted-foreground">
        {$t("centralSettings.flowRules.desc")}
      </p>

      <!-- Compile Status Bar -->
      {#if compileResult.ok}
        <div
          class="flex items-start gap-2 rounded-md border border-green-500/30 bg-green-500/10 px-3 py-2 text-xs text-green-700 dark:text-green-400 min-w-0"
        >
          <CheckCircle2 class="h-4 w-4 shrink-0 mt-0.5" />
          <span class="break-words min-w-0">
            {$t("centralSettings.flowRules.statusValid", {
              values: {
                rules: compileResult.rules.length,
                caps: compileResult.capabilities.length,
                tags: compileResult.tags.length,
              },
            })}
          </span>
        </div>
      {:else if compileResult.error}
        <div
          class="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive min-w-0"
        >
          <AlertCircle class="h-4 w-4 shrink-0 mt-0.5" />
          <span class="break-words font-mono min-w-0">
            {$t("centralSettings.flowRules.statusError", {
              values: {
                line: compileResult.error.line,
                column: compileResult.error.column,
                message: compileResult.error.message,
              },
            })}
          </span>
        </div>
      {/if}

      <!-- Quick Actions -->
      <div class="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-8 text-xs"
          on:click={restoreDefault}
        >
          <RotateCcw class="h-3.5 w-3.5 mr-1.5" />
          {$t("centralSettings.flowRules.restoreDefault")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-8 text-xs"
          disabled={!dirty}
          on:click={revertChanges}
        >
          <Undo2 class="h-3.5 w-3.5 mr-1.5" />
          {$t("centralSettings.flowRules.revert")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="h-8 text-xs"
          on:click={copySource}
        >
          <Copy class="h-3.5 w-3.5 mr-1.5" />
          {$t("common.copy")}
        </Button>
        <Button
          type="button"
          variant={wordWrap ? "secondary" : "outline"}
          size="sm"
          class="h-8 text-xs"
          on:click={() => (wordWrap = !wordWrap)}
        >
          <WrapText class="h-3.5 w-3.5 mr-1.5" />
          {$t("centralSettings.flowRules.wordWrap")}
        </Button>
      </div>

      <!-- Preset Templates -->
      <div class="space-y-1.5">
        <div class="text-xs font-medium text-muted-foreground">
          {$t("centralSettings.flowRules.templatesTitle")}
        </div>
        <div class="flex flex-wrap gap-1.5">
          {#each FLOW_RULE_TEMPLATES as tpl (tpl.id)}
            <button
              type="button"
              class="text-xs px-2.5 py-1 rounded-md border bg-secondary/40 hover:bg-secondary text-secondary-foreground transition-colors active:opacity-70"
              title={$t(tpl.descKey)}
              on:click={() => applyTemplate(tpl.source)}
            >
              {$t(tpl.labelKey)}
            </button>
          {/each}
        </div>
      </div>

      <!-- Source Textarea -->
      <textarea
        bind:this={textareaEl}
        aria-label={$t("centralSettings.flowRules.title")}
        class={cn(
          "w-full min-h-[260px] rounded-md border border-input bg-muted/30 px-3 py-2 font-mono text-xs leading-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y",
          !wordWrap && "whitespace-pre overflow-x-auto",
        )}
        wrap={wordWrap ? "soft" : "off"}
        spellcheck="false"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        placeholder={$t("centralSettings.flowRules.placeholder")}
        {value}
        on:input={handleInput}
        on:keydown={handleKeydown}
      ></textarea>

      <!-- Secondary Collapsible Compiled JSON Preview -->
      <div class="border rounded-md bg-muted/20 overflow-hidden min-w-0">
        <div class="flex items-center justify-between gap-2 px-3 py-2">
          <button
            type="button"
            class="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors min-w-0 flex-1 text-left"
            aria-expanded={previewExpanded}
            on:click={() => (previewExpanded = !previewExpanded)}
          >
            <Code2 class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">
              {$t("centralSettings.flowRules.previewTitle")}
            </span>
            <ChevronDown
              class={cn(
                "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
                previewExpanded && "rotate-180",
              )}
            />
          </button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="h-7 px-2 text-xs shrink-0"
            disabled={!compileResult.ok}
            on:click={(e) => {
              e.stopPropagation();
              copyPreview();
            }}
          >
            <Copy class="h-3 w-3 mr-1" />
            {$t("common.copy")}
          </Button>
        </div>
        {#if previewExpanded}
          <pre
            class="border-t p-3 text-[11px] font-mono leading-4 overflow-x-auto max-h-72 bg-muted/40 whitespace-pre"
          >{compileResult.ok ? compiledJson : $t("centralSettings.flowRules.previewError")}</pre>
        {/if}
      </div>
    </div>
  {/if}
</div>
