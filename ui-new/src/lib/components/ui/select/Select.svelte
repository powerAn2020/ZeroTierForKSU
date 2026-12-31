<script lang="ts">
  import { createEventDispatcher, onDestroy, tick } from "svelte";
  import { ChevronDown, Check } from "lucide-svelte";
  import { cn } from "@/lib/utils";

  interface SelectOption {
    value: string;
    label: string;
    meta?: string;
  }

  export let options: SelectOption[] = [];
  export let value = "";
  export let placeholder = "";
  export let disabled = false;
  export let ariaLabel = "";
  let className: string | undefined = undefined;
  export { className as class };

  const dispatch = createEventDispatcher<{
    change: string;
  }>();

  let open = false;
  let triggerEl: HTMLButtonElement | null = null;
  let menuEl: HTMLDivElement | null = null;
  let menuStyle = "";

  $: selectedOption = options.find((opt) => opt.value === value) || null;

  function portal(node: HTMLElement) {
    if (typeof document !== "undefined") {
      document.body.appendChild(node);
    }
    return {
      destroy() {
        node.remove();
      },
    };
  }

  function updatePosition() {
    if (!triggerEl || typeof window === "undefined") return;
    const rect = triggerEl.getBoundingClientRect();
    const margin = 4;
    const viewportH = window.innerHeight;
    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const estimatedMaxH = 240;
    const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
    const maxH = Math.max(
      96,
      Math.min(estimatedMaxH, openUp ? spaceAbove : spaceBelow),
    );
    const width = Math.max(0, Math.min(rect.width, window.innerWidth - 16));
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - width - 8),
    );

    if (openUp) {
      const bottom = Math.max(8, viewportH - rect.top + margin);
      menuStyle = `left:${left}px;width:${width}px;bottom:${bottom}px;max-height:${maxH}px;`;
    } else {
      const top = Math.max(8, rect.bottom + margin);
      menuStyle = `left:${left}px;width:${width}px;top:${top}px;max-height:${maxH}px;`;
    }
  }

  async function toggleOpen() {
    if (disabled) return;
    if (open) {
      closeMenu();
      return;
    }
    open = true;
    updatePosition();
    await tick();
    updatePosition();
    bindGlobalListeners();
  }

  function closeMenu() {
    if (!open) return;
    open = false;
    unbindGlobalListeners();
  }

  function selectOption(nextValue: string) {
    value = nextValue;
    dispatch("change", nextValue);
    closeMenu();
  }

  function handleWindowPointerDown(e: MouseEvent | TouchEvent) {
    const target = e.target as Node | null;
    if (
      target &&
      (triggerEl?.contains(target) || menuEl?.contains(target))
    ) {
      return;
    }
    closeMenu();
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
      triggerEl?.focus();
    }
  }

  function handleWindowScroll(e: Event) {
    const target = e.target as Node | null;
    if (target && menuEl?.contains(target)) {
      return;
    }
    closeMenu();
  }

  function handleWindowResize() {
    closeMenu();
  }

  let listenersBound = false;
  function bindGlobalListeners() {
    if (listenersBound || typeof window === "undefined") return;
    listenersBound = true;
    window.addEventListener("mousedown", handleWindowPointerDown, true);
    window.addEventListener("touchstart", handleWindowPointerDown, true);
    window.addEventListener("keydown", handleWindowKeydown, true);
    window.addEventListener("scroll", handleWindowScroll, true);
    window.addEventListener("resize", handleWindowResize);
  }

  function unbindGlobalListeners() {
    if (!listenersBound || typeof window === "undefined") return;
    listenersBound = false;
    window.removeEventListener("mousedown", handleWindowPointerDown, true);
    window.removeEventListener("touchstart", handleWindowPointerDown, true);
    window.removeEventListener("keydown", handleWindowKeydown, true);
    window.removeEventListener("scroll", handleWindowScroll, true);
    window.removeEventListener("resize", handleWindowResize);
  }

  $: if (disabled && open) {
    closeMenu();
  }

  onDestroy(() => {
    unbindGlobalListeners();
  });
</script>

<button
  bind:this={triggerEl}
  type="button"
  role="combobox"
  aria-haspopup="listbox"
  aria-expanded={open}
  aria-controls={open ? "zt-select-listbox" : undefined}
  aria-label={ariaLabel || undefined}
  {disabled}
  class={cn(
    "flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-2.5 text-xs font-mono text-foreground ring-offset-background transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
    open && "ring-2 ring-ring ring-offset-2",
    className,
  )}
  on:click={toggleOpen}
>
  <span
    class={cn(
      "truncate text-left flex-1 min-w-0",
      (!selectedOption || selectedOption.value === "") &&
        "text-muted-foreground",
    )}
  >
    {#if selectedOption}
      {selectedOption.label}{#if selectedOption.meta !== undefined && selectedOption.meta !== ""}
        <span class="text-muted-foreground ml-1">({selectedOption.meta})</span>
      {/if}
    {:else}
      {placeholder}
    {/if}
  </span>
  <ChevronDown
    class={cn(
      "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
      open && "rotate-180",
    )}
  />
</button>

{#if open}
  <div
    bind:this={menuEl}
    use:portal
    id="zt-select-listbox"
    role="listbox"
    aria-label={ariaLabel || undefined}
    style={menuStyle}
    class="fixed z-[70] overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md animate-in fade-in-0 zoom-in-95"
  >
    {#each options as opt (opt.value)}
      {@const isSelected = opt.value === value}
      <button
        type="button"
        role="option"
        aria-selected={isSelected}
        class={cn(
          "flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-left text-xs font-mono transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none",
          isSelected && "bg-accent/70 text-accent-foreground font-medium",
        )}
        on:click={() => selectOption(opt.value)}
      >
        <span class="truncate min-w-0 flex-1">
          {opt.label}{#if opt.meta !== undefined && opt.meta !== ""}
            <span class="text-muted-foreground ml-1">({opt.meta})</span>
          {/if}
        </span>
        {#if isSelected}
          <Check class="h-3.5 w-3.5 shrink-0 text-primary" />
        {/if}
      </button>
    {/each}
  </div>
{/if}
