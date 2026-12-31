<script lang="ts">
  import { onMount } from "svelte";
  import { pop } from "@/lib/router";
  import { t } from "svelte-i18n";
  import {
    ArrowLeft,
    Check,
    X,
    Trash2,
    Plus,
    RefreshCw,
    Box,
    Save,
  } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import Input from "@/lib/components/ui/input/Input.svelte";
  import Label from "@/lib/components/ui/label/Label.svelte";
  import Switch from "@/lib/components/ui/switch/Switch.svelte";
  import Select from "@/lib/components/ui/select/Select.svelte";
  import { CentralApi } from "@/api/central";
  import { appStore } from "@/stores/app";
  import { zerotierStore } from "@/stores/zerotier";
  import { toast } from "@/stores/toast";
  import { confirm as confirmStore } from "@/stores/confirm";
  import { memberCache } from "@/stores/memberCache";
  import {
    cn,
    copyToClipboard,
    formatRelativeTime,
    afterNextPaint,
  } from "@/lib/utils";
  import {
    extractNetworkCapabilities,
    extractNetworkTags,
    type NetworkCapabilityDef,
    type NetworkTagDef,
  } from "@/lib/flowRules";
  import type { CentralMember } from "@/types/zerotier";

  export let params: { id: string } = { id: "" };

  let members: CentralMember[] = [];
  let networkCaps: NetworkCapabilityDef[] = [];
  let networkTags: NetworkTagDef[] = [];
  let loading = true;
  let saving = false;

  // Track modified members by ID
  let dirtyMembers = new Set<string>();

  function normalizeMember(m: CentralMember): CentralMember {
    const rawCaps = Array.isArray(m.config?.capabilities)
      ? m.config.capabilities
          .map((c) => Number(c))
          .filter((c) => Number.isFinite(c))
      : [];
    const rawTags: [number, number][] = Array.isArray(m.config?.tags)
      ? m.config.tags
          .filter((pair) => Array.isArray(pair) && pair.length >= 2)
          .map(
            (pair): [number, number] => [
              Number(pair[0]),
              Number(pair[1]) >>> 0,
            ],
          )
          .filter(([id]) => Number.isFinite(id))
      : [];
    return {
      ...m,
      config: {
        ...m.config,
        ipAssignments: Array.isArray(m.config?.ipAssignments)
          ? [...m.config.ipAssignments]
          : [],
        capabilities: rawCaps,
        tags: rawTags,
      },
    };
  }

  async function loadMembers() {
    const cached = $zerotierStore.centralMembers[params.id];
    if (members.length === 0 && cached && cached.length > 0) {
      members = cached.map(normalizeMember);
    }
    loading = true;
    appStore.setLoading(true);
    try {
      const [fetchedMembers, fetchedNetwork] = await Promise.all([
        CentralApi.getMembers(params.id),
        CentralApi.getNetwork(params.id).catch(() => null),
      ]);
      const targetNetwork =
        fetchedNetwork ||
        $zerotierStore.centralNetworks.find((n) => n.id === params.id) ||
        null;
      networkCaps = extractNetworkCapabilities(targetNetwork);
      networkTags = extractNetworkTags(targetNetwork);

      members = fetchedMembers.map(normalizeMember);
      zerotierStore.setCentralMembers(params.id, members);

      // Update cache
      memberCache.setNames(members);

      dirtyMembers.clear();
      dirtyMembers = dirtyMembers; // Trigger reactivity
    } catch (e: any) {
      toast.error(
        $t("centralMembers.loadFailed", { values: { error: e.message || e } }),
      );
    } finally {
      loading = false;
      appStore.setLoading(false);
    }
  }

  function markDirty(memberId: string) {
    dirtyMembers.add(memberId);
    dirtyMembers = dirtyMembers; // Trigger reactivity
  }

  async function saveChanges() {
    if (dirtyMembers.size === 0) return;
    saving = true;

    try {
      const updates = Array.from(dirtyMembers).map(async (memberId) => {
        const member = members.find((m) => m.nodeId === memberId);
        if (!member) return;

        const configPayload: Record<string, any> = {
          authorized: member.config.authorized,
          activeBridge: member.config.activeBridge,
          ipAssignments: member.config.ipAssignments,
        };
        if (networkCaps.length > 0) {
          configPayload.capabilities = member.config.capabilities || [];
        }
        if (networkTags.length > 0) {
          configPayload.tags = member.config.tags || [];
        }

        const payload = {
          name: member.name,
          description: member.description,
          config: configPayload,
        };
        await CentralApi.updateMember(params.id, memberId, payload);
      });

      await Promise.all(updates);
      // Cache saved names
      memberCache.setNames(members);

      toast.success($t("common.success"));
      await loadMembers();
    } catch (e: any) {
      toast.error(
        $t("centralMembers.saveFailed", { values: { error: e.message || e } }),
      );
    } finally {
      saving = false;
    }
  }

  function hasCapability(member: CentralMember, capId: number): boolean {
    return (member.config.capabilities || []).includes(capId);
  }

  function toggleCapability(member: CentralMember, capId: number) {
    const current = member.config.capabilities || [];
    member.config.capabilities = current.includes(capId)
      ? current.filter((id) => id !== capId)
      : [...current, capId].sort((a, b) => a - b);
    members = [...members];
    markDirty(member.nodeId);
  }

  function getMemberTagValue(
    member: CentralMember,
    tagId: number,
  ): number | null {
    const entry = (member.config.tags || []).find((pair) => pair[0] === tagId);
    return entry ? entry[1] : null;
  }

  function setMemberTagValue(
    member: CentralMember,
    tagId: number,
    value: number | null,
  ) {
    const rest = (member.config.tags || []).filter((pair) => pair[0] !== tagId);
    if (value === null || !Number.isFinite(value)) {
      member.config.tags = rest;
    } else {
      const nextEntry: [number, number] = [tagId, value >>> 0];
      member.config.tags = [...rest, nextEntry].sort(
        (a, b) => a[0] - b[0],
      );
    }
    members = [...members];
    markDirty(member.nodeId);
  }

  function handleTagEnumChange(
    member: CentralMember,
    tagId: number,
    raw: string,
  ) {
    if (raw === "") {
      setMemberTagValue(member, tagId, null);
      return;
    }
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      setMemberTagValue(member, tagId, parsed >>> 0);
    }
  }

  function toggleTagFlag(
    member: CentralMember,
    tag: NetworkTagDef,
    mask: number,
  ) {
    const current = getMemberTagValue(member, tag.id);
    const base = current !== null ? current : (tag.default ?? 0);
    const next =
      (base & mask) === mask ? (base & ~mask) >>> 0 : (base | mask) >>> 0;
    setMemberTagValue(member, tag.id, next);
  }

  function handleTagNumberInput(
    member: CentralMember,
    tagId: number,
    raw: string,
  ) {
    const trimmed = raw.trim();
    if (!trimmed) {
      setMemberTagValue(member, tagId, null);
      return;
    }
    const parsed = parseInt(trimmed, 10);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      setMemberTagValue(member, tagId, parsed >>> 0);
    }
  }

  function updateMemberInfo(
    member: CentralMember,
    updates: Partial<CentralMember>,
  ) {
    Object.assign(member, updates);
    members = [...members];
    markDirty(member.nodeId);
  }

  function toggleAuth(member: CentralMember) {
    member.config.authorized = !member.config.authorized;
    members = [...members];
    markDirty(member.nodeId);
  }

  function toggleBridge(member: CentralMember) {
    member.config.activeBridge = !member.config.activeBridge;
    members = [...members];
    markDirty(member.nodeId);
  }

  function updateIp(member: CentralMember, index: number, value: string) {
    const newIps = [...member.config.ipAssignments];
    newIps[index] = value;
    member.config.ipAssignments = newIps;
    members = [...members];
    markDirty(member.nodeId);
  }

  function addIp(member: CentralMember) {
    member.config.ipAssignments = [...member.config.ipAssignments, ""];
    members = [...members];
    markDirty(member.nodeId);
  }

  function removeIp(member: CentralMember, index: number) {
    member.config.ipAssignments = member.config.ipAssignments.filter(
      (_, idx) => idx !== index,
    );
    members = [...members];
    markDirty(member.nodeId);
  }

  async function deleteMember(memberId: string) {
    confirmStore.open({
      title: $t("centralMembers.delete.title"),
      message: $t("centralMembers.delete.message"),
      confirmText: $t("centralMembers.delete.confirm"),
      variant: "destructive",
      onConfirm: async () => {
        try {
          await CentralApi.deleteMember(params.id, memberId);
          members = members.filter((m) => m.nodeId !== memberId);
          dirtyMembers.delete(memberId);
          dirtyMembers = dirtyMembers;
          toast.success($t("common.success"));
        } catch (e: any) {
          toast.error(
            $t("centralMembers.deleteFailed", {
              values: { error: e.message || e },
            }),
          );
        }
      },
    });
  }

  async function handleCopy(text: string) {
    const ok = await copyToClipboard(text);
    if (ok) toast.success($t("common.copied"));
    else toast.error($t("common.copyFailed"));
  }

  onMount(() => {
    return afterNextPaint(() => {
      loadMembers();
    });
  });
</script>

<div class="p-4 space-y-4 pb-24">
  <div
    class="sticky top-0 z-50 bg-background/95 py-4 -mt-4 -mx-4 px-4 border-b mb-4 flex items-center gap-4"
  >
    <Button variant="ghost" size="icon" on:click={() => pop()}>
      <ArrowLeft class="h-5 w-5" />
    </Button>
    <div class="flex-1">
      <h1 class="text-2xl font-bold tracking-tight">
        {$t("centralMembers.title")}
      </h1>
      <p class="text-sm text-muted-foreground font-mono">
        {params.id}
      </p>
    </div>
    <div class="flex items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        on:click={loadMembers}
        disabled={loading || saving}
      >
        <RefreshCw class={cn("h-4 w-4", loading && "animate-spin")} />
      </Button>
      <Button
        disabled={saving || loading || dirtyMembers.size === 0}
        on:click={saveChanges}
      >
        {#if saving}
          {$t("common.saving")}
        {:else}
          <div class="relative">
            <Save class="h-4 w-4 mr-2" />
            {#if dirtyMembers.size > 0}
              <span class="absolute -top-1 -right-1 flex h-2 w-2">
                <span
                  class="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"
                ></span>
                <span
                  class="relative inline-flex rounded-full h-2 w-2 bg-red-500"
                ></span>
              </span>
            {/if}
          </div>
          {$t("common.save")}
        {/if}
      </Button>
    </div>
  </div>

  {#if loading && members.length === 0}
    <div class="space-y-4">
      <div class="h-20 bg-muted animate-pulse rounded"></div>
      <div class="h-20 bg-muted animate-pulse rounded"></div>
      <div class="h-20 bg-muted animate-pulse rounded"></div>
    </div>
  {:else if members.length === 0}
    <div class="text-center py-12 text-muted-foreground">
      {$t("centralMembers.none")}
    </div>
  {:else}
    <div class="grid grid-cols-1 gap-3">
      {#each members as member (member.nodeId)}
        <div
          class={cn(
            "bg-card text-card-foreground border rounded-lg p-4 space-y-3 relative w-full min-w-0 overflow-hidden transition-colors",
            dirtyMembers.has(member.nodeId) && "border-primary/50 bg-primary/5",
          )}
        >
          <!-- Header & Basic Info -->
          <div class="space-y-4">
            <div class="flex items-start justify-between">
              <div class="flex items-center gap-2">
                <span
                  class={cn(
                    "w-2.5 h-2.5 rounded-full shrink-0",
                    member.lastOnline && Date.now() - member.lastOnline < 120000
                      ? "bg-green-500"
                      : "bg-muted-foreground/30",
                  )}
                ></span>
                <h3 class="font-bold font-mono text-lg">{member.nodeId}</h3>
              </div>
              <div class="flex gap-1">
                <Button
                  size="sm"
                  variant={member.config.authorized ? "default" : "outline"}
                  class={cn(
                    "h-8 gap-1 transition-all",
                    member.config.authorized &&
                      "bg-green-600 hover:bg-green-700 text-white",
                  )}
                  on:click={() => toggleAuth(member)}
                  disabled={loading || saving}
                >
                  {#if member.config.authorized}
                    <Check class="h-3 w-3" /> {$t("centralMembers.auth")}
                  {:else}
                    <X class="h-3 w-3" /> {$t("centralMembers.auth")}
                  {/if}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  class="h-8 w-8 text-destructive"
                  on:click={() => deleteMember(member.nodeId)}
                  disabled={loading || saving}
                >
                  <Trash2 class="h-4 w-4" />
                </Button>
              </div>
            </div>

            <!-- Editable Info -->
            <div class="grid gap-3">
              <div class="grid gap-1">
                <Label class="text-xs text-muted-foreground"
                  >{$t("centralMembers.fields.name")}</Label
                >
                <Input
                  class="h-8"
                  value={member.name || ""}
                  placeholder={$t("centralMembers.fields.name")}
                  on:input={(e) =>
                    updateMemberInfo(member, {
                      name: (e.target as HTMLInputElement).value,
                    })}
                />
              </div>
              <div class="grid gap-1">
                <Label class="text-xs text-muted-foreground"
                  >{$t("centralMembers.fields.desc")}</Label
                >
                <Input
                  class="h-8"
                  value={member.description || ""}
                  placeholder={$t("centralMembers.fields.desc")}
                  on:input={(e) =>
                    updateMemberInfo(member, {
                      description: (e.target as HTMLInputElement).value,
                    })}
                />
              </div>
            </div>

            <!-- Details Grid -->
            <div class="grid grid-cols-2 gap-2 text-xs bg-muted/30 p-2 rounded">
              <div>
                <span class="text-muted-foreground block"
                  >{$t("centralMembers.fields.lastSeen")}</span
                >
                <span class="font-mono"
                  >{formatRelativeTime(member.lastOnline, $t)}</span
                >
              </div>
              <div>
                <span class="text-muted-foreground block"
                  >{$t("centralMembers.fields.version")}</span
                >
                <span>{member.clientVersion || $t("common.unknown")}</span>
              </div>
              <div class="col-span-2 min-w-0">
                <span class="text-muted-foreground block"
                  >{$t("centralMembers.fields.physAddr")}</span
                >
                {#if member.physicalAddress}
                  <button
                    type="button"
                    class="block w-full overflow-x-auto no-scrollbar whitespace-nowrap text-left font-mono active:opacity-70"
                    title={member.physicalAddress}
                    on:click={() => handleCopy(member.physicalAddress)}
                  >
                    {member.physicalAddress}
                  </button>
                {:else}
                  <span class="font-mono">{$t("common.unknown")}</span>
                {/if}
              </div>
            </div>
          </div>

          <!-- Configuration -->
          <div class="bg-muted/30 p-3 rounded text-sm space-y-3">
            <!-- Managed IPs -->
            <div class="space-y-2">
              <div class="flex justify-between items-center">
                <span class="font-medium text-muted-foreground"
                  >{$t("centralMembers.managedIps.title")}</span
                >
                <Button
                  size="sm"
                  variant="ghost"
                  class="h-6 text-xs"
                  on:click={() => addIp(member)}
                >
                  <Plus class="h-3 w-3 mr-1" />
                  {$t("centralMembers.managedIps.add")}
                </Button>
              </div>
              {#each member.config.ipAssignments as ip, i}
                <div class="flex gap-2">
                  <Input
                    class="h-8 font-mono"
                    value={ip}
                    on:input={(e) =>
                      updateIp(member, i, (e.target as HTMLInputElement).value)}
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    class="h-8 w-8 text-muted-foreground hover:text-destructive"
                    on:click={() => removeIp(member, i)}
                  >
                    <X class="h-3 w-3" />
                  </Button>
                </div>
              {/each}
            </div>

            <!-- Bridge Mode -->
            <div class="flex items-center justify-between border-t pt-2 mt-2">
              <span class="text-muted-foreground flex items-center gap-1">
                <Box class="h-3 w-3" />
                {$t("centralMembers.bridge")}
              </span>
              <Switch
                checked={member.config.activeBridge}
                on:checkedChange={() => toggleBridge(member)}
                disabled={loading || saving}
              />
            </div>

            <!-- Capabilities (shown only when defined by network Flow Rules) -->
            {#if networkCaps.length > 0}
              <div class="border-t pt-2 mt-2 space-y-2">
                <span class="font-medium text-muted-foreground block">
                  {$t("centralMembers.capabilities.title")}
                </span>
                <div class="flex flex-wrap gap-1.5">
                  {#each networkCaps as cap (cap.id)}
                    {@const active = hasCapability(member, cap.id)}
                    <button
                      type="button"
                      disabled={loading || saving}
                      class={cn(
                        "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border transition-colors active:opacity-70 disabled:opacity-50",
                        active
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-foreground border-input hover:bg-muted",
                      )}
                      on:click={() => toggleCapability(member, cap.id)}
                    >
                      <span class="font-mono font-medium">{cap.name}</span>
                      <span
                        class={cn(
                          "text-[10px] font-mono",
                          active ? "opacity-80" : "text-muted-foreground",
                        )}
                      >
                        #{cap.id}
                      </span>
                      {#if cap.default}
                        <span
                          class={cn(
                            "text-[10px] px-1 rounded",
                            active
                              ? "bg-primary-foreground/20"
                              : "bg-secondary text-secondary-foreground",
                          )}
                        >
                          {$t("centralMembers.capabilities.default")}
                        </span>
                      {/if}
                    </button>
                  {/each}
                </div>
              </div>
            {/if}

            <!-- Tags (shown only when defined by network Flow Rules) -->
            {#if networkTags.length > 0}
              <div class="border-t pt-2 mt-2 space-y-2.5">
                <span class="font-medium text-muted-foreground block">
                  {$t("centralMembers.tags.title")}
                </span>
                {#each networkTags as tag (tag.id)}
                  {@const currentVal = getMemberTagValue(member, tag.id)}
                  {@const enumEntries = Object.entries(tag.enums || {}).sort(
                    (a, b) => a[1] - b[1],
                  )}
                  {@const flagEntries = Object.entries(tag.flags || {}).sort(
                    (a, b) => a[1] - b[1],
                  )}
                  {@const effectiveVal =
                    currentVal !== null ? currentVal : (tag.default ?? 0)}
                  <div class="space-y-1.5 min-w-0">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <span class="text-xs font-mono font-medium">
                          {tag.name}
                        </span>
                        <span class="text-[10px] font-mono text-muted-foreground">
                          #{tag.id}
                        </span>
                        {#if tag.default !== null}
                          <span class="text-[10px] text-muted-foreground">
                            ({$t("centralMembers.tags.defaultValue", {
                              values: { value: tag.default },
                            })})
                          </span>
                        {/if}
                      </div>
                      {#if currentVal !== null}
                        <button
                          type="button"
                          disabled={loading || saving}
                          class="text-[10px] text-muted-foreground hover:text-destructive whitespace-nowrap"
                          on:click={() => setMemberTagValue(member, tag.id, null)}
                        >
                          {$t("centralMembers.tags.clear")}
                        </button>
                      {/if}
                    </div>

                    {#if enumEntries.length > 0}
                      <Select
                        ariaLabel={tag.name}
                        disabled={loading || saving}
                        value={currentVal !== null ? String(currentVal) : ""}
                        placeholder={$t("centralMembers.tags.unset")}
                        options={[
                          {
                            value: "",
                            label: $t("centralMembers.tags.unset"),
                          },
                          ...enumEntries.map(([enumName, enumVal]) => ({
                            value: String(enumVal),
                            label: enumName,
                            meta: String(enumVal),
                          })),
                        ]}
                        on:change={(e) =>
                          handleTagEnumChange(member, tag.id, e.detail)}
                      />
                    {:else if flagEntries.length > 0}
                      <div class="flex flex-wrap gap-1.5">
                        {#each flagEntries as [flagName, mask]}
                          {@const checked = (effectiveVal & mask) === mask}
                          <button
                            type="button"
                            disabled={loading || saving}
                            class={cn(
                              "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono border transition-colors active:opacity-70 disabled:opacity-50",
                              checked
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-background text-foreground border-input hover:bg-muted",
                            )}
                            on:click={() => toggleTagFlag(member, tag, mask)}
                          >
                            {flagName}
                          </button>
                        {/each}
                      </div>
                    {:else}
                      <Input
                        type="number"
                        min="0"
                        max="4294967295"
                        class="h-8 font-mono text-xs"
                        disabled={loading || saving}
                        placeholder={tag.default !== null
                          ? String(tag.default)
                          : $t("centralMembers.tags.valuePlaceholder")}
                        value={currentVal !== null ? String(currentVal) : ""}
                        on:input={(e) =>
                          handleTagNumberInput(
                            member,
                            tag.id,
                            (e.target as HTMLInputElement).value,
                          )}
                      />
                    {/if}
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>
