<template>
  <div>
    <NuxtLinkLocale :to="localePath('/')" class="flex">
      <!-- Inline SVG instead of <NuxtImg>: no request, so it is there on first paint in both themes -->
      <LayoutHeaderLogoMark class="h-7 w-auto text-[#1F2123] dark:text-[#FCFCFC]" />
      <span v-if="showTitle && title" class="ml-3 self-center font-bold">
        {{ $t(title) }}
      </span>
    </NuxtLinkLocale>
  </div>
</template>

<script setup lang="ts">
const { title, showTitle } = useConfig().value.header;
const { localePath } = useI18nDocs();
</script>
