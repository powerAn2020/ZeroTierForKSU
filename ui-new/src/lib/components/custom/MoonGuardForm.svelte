<script lang="ts">
  import { createEventDispatcher } from "svelte";
  import { t } from "svelte-i18n";
  import {
    Eye,
    EyeOff,
    Loader2,
    CheckCircle2,
    AlertTriangle,
    Activity,
    X,
  } from "lucide-svelte";
  import Button from "@/lib/components/ui/button/Button.svelte";
  import Input from "@/lib/components/ui/input/Input.svelte";
  import Label from "@/lib/components/ui/label/Label.svelte";
  import Switch from "@/lib/components/ui/switch/Switch.svelte";
  import {
    MoonGuardApi,
    MoonGuardApiError,
    normalizeBaseUrl,
  } from "@/api/moonGuard";
  import type { MoonGuardServer } from "@/types/zerotier";

  const MOON_ID_REGEX = /^[0-9a-fA-F]{10}$/;

  export let initial: Partial<MoonGuardServer> = {};
  export let mode: "create" | "edit" = "create";
  export let saving = false;
  export let closable = true;

  const dispatch = createEventDispatcher<{
    submit: Omit<MoonGuardServer, "id" | "createdAt">;
    close: void;
  }>();

  let name = initial.name ?? "";
  let moonId = initial.moonId ?? "";
  let baseUrl = initial.baseUrl ?? "";
  let secret = initial.secret ?? "";
  let allowInsecureTls = initial.allowInsecureTls ?? false;
  let showSecret = false;

  let testing = false;
  let testResult: { ok: boolean; message: string; isAuthError?: boolean } | null = null;
  let formError = "";

  $: trimmedMoonId = moonId.trim().toLowerCase();
  $: isMoonIdValid = trimmedMoonId === "" || MOON_ID_REGEX.test(trimmedMoonId);
  $: canSubmit =
    !saving &&
    name.trim().length > 0 &&
    baseUrl.trim().length > 0 &&
    secret.trim().length > 0 &&
    isMoonIdValid;

  function validateForm(): Omit<MoonGuardServer, "id" | "createdAt"> | null {
    formError = "";
    const trimmedName = name.trim();
    const trimmedSecret = secret.trim();
    if (!trimmedName) {
      formError = $t("moonGuard.form.errors.nameRequired");
      return null;
    }
    if (!isMoonIdValid) {
      formError = $t("moonGuard.form.errors.invalidMoonId");
      return null;
    }
    let normalizedUrl: string;
    try {
      normalizedUrl = normalizeBaseUrl(baseUrl);
    } catch {
      formError = $t("moonGuard.form.errors.invalidUrl");
      return null;
    }
    if (!trimmedSecret) {
      formError = $t("moonGuard.form.errors.secretRequired");
      return null;
    }
    return {
      name: trimmedName,
      moonId: trimmedMoonId || undefined,
      baseUrl: normalizedUrl,
      secret: trimmedSecret,
      allowInsecureTls,
    };
  }

  async function handleTestConnection() {
    if (testing) return;
    testResult = null;
    formError = "";

    let normalizedUrl: string;
    try {
      normalizedUrl = normalizeBaseUrl(baseUrl);
    } catch {
      formError = $t("moonGuard.form.errors.invalidUrl");
      return;
    }
    const trimmedSecret = secret.trim();
    if (!trimmedSecret) {
      formError = $t("moonGuard.form.errors.secretRequired");
      return;
    }

    testing = true;
    try {
      const res = await MoonGuardApi.health({
        baseUrl: normalizedUrl,
        secret: trimmedSecret,
        allowInsecureTls,
      });
      const tsText = res.timestamp
        ? new Date(res.timestamp * 1000).toLocaleString()
        : "-";
      testResult = {
        ok: true,
        message: $t("moonGuard.form.testSuccess", {
          values: { service: res.service || "zt-moon-api", time: tsText },
        }),
      };
    } catch (err: unknown) {
      if (err instanceof MoonGuardApiError && err.isAuthError) {
        testResult = {
          ok: false,
          isAuthError: true,
          message: $t("moonGuard.errors.authFailed"),
        };
      } else if (err instanceof MoonGuardApiError && err.isRateLimited) {
        testResult = {
          ok: false,
          message: $t("moonGuard.errors.rateLimited"),
        };
      } else if (err instanceof MoonGuardApiError && err.isTlsError) {
        testResult = {
          ok: false,
          message: $t("moonGuard.errors.tlsFailed"),
        };
      } else {
        const msg = err instanceof Error ? err.message : String(err ?? "");
        testResult = {
          ok: false,
          message: $t("moonGuard.form.testFailed", { values: { error: msg } }),
        };
      }
    } finally {
      testing = false;
    }
  }

  function handleSubmit() {
    const validated = validateForm();
    if (!validated) return;
    dispatch("submit", validated);
  }
</script>

<form
  class="bg-card text-card-foreground border rounded-xl p-4 shadow-sm space-y-4 w-full min-w-0 animate-in slide-in-from-top-2 fade-in"
  on:submit|preventDefault={handleSubmit}
>
  <div class="flex items-center justify-between gap-2">
    <h3 class="font-semibold text-base">
      {mode === "create"
        ? $t("moonGuard.form.createTitle")
        : $t("moonGuard.form.editTitle")}
    </h3>
    {#if closable}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="h-8 w-8"
        disabled={saving}
        aria-label={$t("common.cancel")}
        on:click={() => dispatch("close")}
      >
        <X class="h-4 w-4" />
      </Button>
    {/if}
  </div>

  <div class="grid gap-3">
    <div class="grid gap-1.5">
      <Label>{$t("moonGuard.form.name")}</Label>
      <Input
        placeholder={$t("moonGuard.form.namePlaceholder")}
        bind:value={name}
        disabled={saving}
      />
    </div>

    <div class="grid gap-1.5">
      <Label>{$t("moonGuard.form.moonId")}</Label>
      <Input
        placeholder={$t("moonGuard.form.moonIdPlaceholder")}
        maxlength={10}
        bind:value={moonId}
        disabled={saving}
        class="font-mono uppercase"
      />
      <p class="text-xs text-muted-foreground">
        {$t("moonGuard.form.moonIdDesc")}
      </p>
      {#if !isMoonIdValid}
        <p class="text-xs text-destructive">
          {$t("moonGuard.form.errors.invalidMoonId")}
        </p>
      {/if}
    </div>

    <div class="grid gap-1.5">
      <Label>{$t("moonGuard.form.baseUrl")}</Label>
      <Input
        placeholder="https://203.0.113.10:8443"
        bind:value={baseUrl}
        disabled={saving}
        class="font-mono text-sm"
      />
    </div>

    <div class="grid gap-1.5">
      <Label>{$t("moonGuard.form.secret")}</Label>
      <div class="flex gap-2">
        <Input
          type={showSecret ? "text" : "password"}
          placeholder={$t("moonGuard.form.secretPlaceholder")}
          bind:value={secret}
          disabled={saving}
          class="font-mono text-xs flex-1 min-w-0"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          class="shrink-0"
          aria-label={showSecret
            ? $t("moonGuard.form.hideSecret")
            : $t("moonGuard.form.showSecret")}
          on:click={() => (showSecret = !showSecret)}
        >
          {#if showSecret}
            <EyeOff class="h-4 w-4" />
          {:else}
            <Eye class="h-4 w-4" />
          {/if}
        </Button>
      </div>
      <p class="text-xs text-muted-foreground">
        {$t("moonGuard.form.secretDesc")}
      </p>
    </div>

    <div class="flex items-center justify-between gap-3 pt-1">
      <Label class="flex flex-col gap-0.5 min-w-0">
        <span>{$t("moonGuard.form.allowInsecureTls")}</span>
        <span class="text-xs font-normal text-muted-foreground">
          {$t("moonGuard.form.allowInsecureTlsDesc")}
        </span>
      </Label>
      <Switch
        checked={allowInsecureTls}
        on:checkedChange={(e) => (allowInsecureTls = e.detail)}
        disabled={saving}
      />
    </div>
  </div>

  {#if formError}
    <div
      class="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2 flex items-start gap-2"
    >
      <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" />
      <span class="break-words min-w-0">{formError}</span>
    </div>
  {/if}

  {#if testResult}
    <div
      class={testResult.ok
        ? "text-xs text-green-700 dark:text-green-300 bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2 flex items-start gap-2"
        : "text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2 flex items-start gap-2"}
    >
      {#if testResult.ok}
        <CheckCircle2 class="h-4 w-4 shrink-0 mt-0.5" />
      {:else}
        <AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" />
      {/if}
      <div class="space-y-1 min-w-0 break-words">
        <div>{testResult.message}</div>
        {#if testResult.isAuthError}
          <div class="font-medium">{$t("moonGuard.errors.fail2banHint")}</div>
        {/if}
      </div>
    </div>
  {/if}

  <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={testing || saving}
      on:click={handleTestConnection}
    >
      {#if testing}
        <Loader2 class="h-4 w-4 animate-spin mr-1.5" />
      {:else}
        <Activity class="h-4 w-4 mr-1.5" />
      {/if}
      {$t("moonGuard.form.testConnection")}
    </Button>

    <div class="flex items-center gap-2">
      {#if closable}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={saving}
          on:click={() => dispatch("close")}
        >
          {$t("common.cancel")}
        </Button>
      {/if}
      <Button type="submit" size="sm" disabled={!canSubmit}>
        {#if saving}
          <Loader2 class="h-4 w-4 animate-spin mr-1.5" />
        {/if}
        {$t("common.save")}
      </Button>
    </div>
  </div>
</form>
