<script setup lang="ts">
import ResultPanel from "../components/ResultPanel.vue";
import type { Endpoint } from "../api/endpoints";
import { useMessage } from "../api/useRequest";
const props = defineProps<{ endpoint: Endpoint }>();
const result = useMessage(() => props.endpoint);
</script>

<template>
  <h1>{{ endpoint.title }}</h1>
  <code>GET {{ endpoint.path }}</code>
  <ResultPanel :result="result" :pending="!result" />
</template>
