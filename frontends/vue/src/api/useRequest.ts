import {
  computed,
  onScopeDispose,
  shallowRef,
  watch,
  type MaybeRefOrGetter,
  toValue,
} from "vue";
import { useSession } from "../auth/session";
import { bearer } from "../auth/token";
import { apiRequest, type ApiResult } from "./client";
import type { Endpoint } from "./endpoints";

export function useMessage(
  endpoint: MaybeRefOrGetter<Pick<Endpoint, "auth" | "method" | "path">>,
) {
  const { user } = useSession();
  const token = computed(() =>
    toValue(endpoint).auth ? bearer(user.value) : undefined,
  );
  const result = shallowRef<ApiResult | null>(null);
  watch(
    [() => toValue(endpoint), token],
    ([request, accessToken], _, onCleanup) => {
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      result.value = null;
      void apiRequest(request, accessToken, controller.signal)
        .then((response) => {
          if (!controller.signal.aborted) result.value = response;
        })
        .catch(() => {
          /* Navigation cancels the request. */
        });
    },
    { immediate: true },
  );
  return result;
}

export function useExecute(endpoint: Endpoint, omit: () => boolean) {
  const { user } = useSession();
  const token = computed(() =>
    endpoint.auth && !omit() ? bearer(user.value) : undefined,
  );
  const pending = shallowRef(false);
  const result = shallowRef<ApiResult | null>(null);
  let request: AbortController | undefined;
  onScopeDispose(() => request?.abort());

  async function execute() {
    if (pending.value) return;
    pending.value = true;
    const controller = new AbortController();
    request = controller;
    try {
      const response = await apiRequest(
        endpoint,
        token.value,
        controller.signal,
      );
      if (!controller.signal.aborted) result.value = response;
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    } finally {
      request = undefined;
      if (!controller.signal.aborted) pending.value = false;
    }
  }

  return {
    result,
    pending,
    willAttach: computed(() => !!token.value),
    execute,
  };
}
