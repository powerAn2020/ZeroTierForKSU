<script lang="ts">
  import { onDestroy } from "svelte";
  import { location, matchRoute } from "../router";

  export let routes: Record<string, any> = {};

  const KEEP_ALIVE_PATHS = ["/", "/local", "/central", "/settings"];

  let visitedTabs: Record<string, boolean> = {};
  let activeTab: string | null = null;
  let SubComponent: any = null;
  let subParams: Record<string, string> = {};

  // Subscribe to location changes
  const unsubscribe = location.subscribe(($location) => {
    const currentPath = $location.path;
    if (KEEP_ALIVE_PATHS.includes(currentPath) && routes[currentPath]) {
      activeTab = currentPath;
      if (!visitedTabs[currentPath]) {
        visitedTabs = { ...visitedTabs, [currentPath]: true };
      }
      SubComponent = null;
      subParams = {};
      return;
    }

    const match = matchRoute(currentPath, routes);
    activeTab = null;
    if (match) {
      SubComponent = match.component;
      subParams = match.params;
    } else if (routes["*"]) {
      SubComponent = routes["*"];
      subParams = {};
    } else {
      SubComponent = null;
      subParams = {};
    }
  });

  onDestroy(() => {
    unsubscribe();
  });
</script>

{#each KEEP_ALIVE_PATHS as tabPath (tabPath)}
  {#if visitedTabs[tabPath] && routes[tabPath]}
    <div class:hidden={activeTab !== tabPath}>
      <svelte:component this={routes[tabPath]} params={{}} />
    </div>
  {/if}
{/each}

{#if !activeTab && SubComponent}
  <svelte:component this={SubComponent} params={subParams} />
{/if}
