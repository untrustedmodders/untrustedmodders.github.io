<template>
  <section class="relative isolate mx-auto flex max-w-[980px] flex-col items-center gap-2 py-8 md:py-12 md:pb-8 lg:py-16 lg:pb-10">
    <!-- Spans the screen (2rem short of it, so a scrollbar never makes it overflow) and fades
         out to nothing on every side, so it has no visible border.
         The box is rendered on the server too: in its place <ClientOnly> would leave an
         empty span that takes a flex gap, and the hero would jump up once it is replaced -->
    <div
        aria-hidden="true"
        class="absolute inset-y-0 left-1/2 -z-10 w-[calc(100vw-2rem)] -translate-x-1/2"
        style="
          mask-image: linear-gradient(to right, transparent, #000 25%, #000 75%, transparent),
            linear-gradient(to bottom, transparent, #000 20%, #000 80%, transparent);
          mask-composite: intersect;
        "
    >
      <ClientOnly>
        <HeroLangField />
      </ClientOnly>
    </div>
    <NuxtLink
        v-if="announcement"
        :to="announcement.to"
        :target="announcement.target"
        class="inline-flex items-center rounded-lg bg-muted px-3 py-1 text-sm font-medium"
    >
      <template v-if="announcement.icon">
        <SmartIcon :name="announcement.icon" :size="16" />
        <UiSeparator class="mx-2 h-4" orientation="vertical" />
      </template>
      <span class="sm:hidden">{{ announcement.title }}</span>
      <!-- The version arrives after the page is shown, so it gets a slot of fixed size:
           otherwise the badge, and everything below it, jumps when it replaces the spinner -->
      <span class="hidden items-center sm:inline-flex">
        {{ announcement.title }}
        <span v-if="!error" class="ml-1 inline-flex h-5 min-w-14 items-center justify-center tabular-nums">
          <Icon v-if="loading" name="lucide:refresh-ccw" class="size-3.5 animate-spin text-muted-foreground" />
          <template v-else>{{ release?.tag }}</template>
        </span>
      </span>
      <Icon name="lucide:arrow-right" class="ml-1 size-4" />
    </NuxtLink>

    <h1 class="text-center text-3xl font-bold leading-tight tracking-tighter md:text-6xl lg:leading-[1.1]">
      <ContentSlot :use="$slots.title" unwrap="p" />
    </h1>
    <span class="max-w-[750px] text-center text-lg text-muted-foreground sm:text-xl">
      <ContentSlot :use="$slots.description" unwrap="p" />
    </span>

    <section class="flex w-full flex-wrap items-center justify-center gap-3 py-4">
      <NuxtLink
          v-for="(action, i) in actions"
          :key="i"
          :to="action.to"
          :target="action.target"
      >
        <UiButton :variant="action.variant">
          <SmartIcon v-if="action.leftIcon" :name="action.leftIcon" class="mr-1" />
          {{ action.name }}
          <SmartIcon v-if="action.rightIcon" :name="action.rightIcon" class="ml-1" />
        </UiButton>
      </NuxtLink>
    </section>
  </section>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';

const props = defineProps<{
  git: {
    owner: string;
    repo: string;
  }
  announcement?: {
    to?: string;
    target?: Target;
    icon?: string;
    title: string;
  };
  actions: [{
    name: string;
    leftIcon?: string;
    rightIcon?: string;
    variant?: 'default' | 'link' | 'destructive' | 'outline' | 'secondary' | 'ghost';
    to: string;
    target?: Target;
  }];
}>();
defineSlots();

type GitHubRelease = {
  name: string;
  tag: string;
  url: string;
}

const release = ref<GitHubRelease | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

// Unauthenticated GitHub API allows 60 requests/hour per IP, so the answer is
// cached in the browser instead of being fetched on every visit.
const CACHE_TTL_MS = 60 * 60 * 1000;

const readCache = (key: string): GitHubRelease | null => {
  try {
    const cached = JSON.parse(localStorage.getItem(key) ?? 'null');
    return cached && Date.now() - cached.time < CACHE_TTL_MS ? cached.release : null;
  } catch {
    return null;
  }
};

const writeCache = (key: string, value: GitHubRelease) => {
  try {
    localStorage.setItem(key, JSON.stringify({ time: Date.now(), release: value }));
  } catch {
    // Storage unavailable (private mode, blocked site data), so just skip caching
  }
};

const fetchLatestRelease = async () => {
  loading.value = true;
  error.value = null;
  release.value = null;

  const cacheKey = `latest-release:${props.git.owner}/${props.git.repo}`;
  const cached = readCache(cacheKey);
  if (cached) {
    release.value = cached;
    loading.value = false;
    return;
  }

  try {
    const response = await fetch(`https://api.github.com/repos/${props.git.owner}/${props.git.repo}/releases/latest`);
    if (!response.ok) throw new Error(`GitHub API responded with status: ${response.status}`);

    const data = await response.json();
    release.value = {
      name: data.name,
      tag: data.tag_name,
      url: data.html_url
    };
    writeCache(cacheKey, release.value);
  } catch (err) {
    error.value = 'Failed to load latest release';
  } finally {
    loading.value = false;
  }
};

// Fetch release on component mount and watch for prop changes
onMounted(fetchLatestRelease);
watch(() => [props.git.owner, props.git.repo], fetchLatestRelease);
</script>
