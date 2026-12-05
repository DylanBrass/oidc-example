<script setup lang="ts">
import { computed, onErrorCaptured, ref, watch } from "vue";
import { RouterView, useRoute, useRouter } from "vue-router";
import { navigation } from "./navigation";
import { returnPath } from "./auth/oidc";
import { useSession } from "./auth/session";
import { useSessionAction } from "./auth/useSessionAction";

defineProps<{ restoreFailed: boolean }>();
const session = useSession();
const { user } = session;
const visibleLinks = computed(() =>
  navigation.filter(([, , requirement]) =>
    requirement === true
      ? !!user.value
      : !requirement || session.allows(requirement),
  ),
);
const route = useRoute();
const router = useRouter();
const { pending, failed, run } = useSessionAction();
const appError = ref(false);

function login() {
  const destination =
    route.name === "signin" ? returnPath(route.query.return) : route.fullPath;
  return run(() => session.login(destination));
}
onErrorCaptured(() => {
  appError.value = true;
  return false;
});
watch(
  () => route.path,
  () => {
    appError.value = false;
  },
);
watch(user, () => {
  if (!user.value && route.meta.requiresAuth) {
    void router.replace({ name: "signin", query: { return: route.fullPath } });
  } else if (route.meta.permission && !session.allows(route.meta.permission)) {
    void router.replace({ name: "forbidden" });
  }
});
</script>

<template>
  <a href="#main" class="skip">Skip to content</a>
  <header>
    <div>
      <nav aria-label="Main visibleLinks">
        <RouterLink
          v-for="[path, label] in visibleLinks"
          :key="path"
          :to="path"
          >{{ label }}</RouterLink
        >
      </nav>
      <div class="actions">
        <span role="status">{{ user ? "Signed in" : "Signed out" }}</span>
        <button v-if="user" :disabled="pending" @click="run(session.logout)">
          Log out
        </button>
        <template v-else>
          <button :disabled="pending" @click="login()">Log in</button>
        </template>
      </div>
      <p v-if="failed" role="alert">
        The identity provider is unavailable or the session operation failed.
      </p>
      <p v-else-if="restoreFailed && !user" role="alert">
        The session could not be restored. Log in to continue.
      </p>
    </div>
  </header>
  <main id="main" tabindex="-1">
    <template v-if="appError"
      ><h1>Unexpected application error</h1>
      <p>Reload the application to try again.</p></template
    >
    <RouterView v-else />
  </main>
</template>
