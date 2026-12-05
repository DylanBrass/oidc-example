import { createRouter, createWebHistory } from "vue-router";
import { endpoints, type Permission } from "./api/endpoints";
import StatusPage from "./features/StatusPage.vue";
import type { createSession } from "./auth/session";

declare module "vue-router" {
  interface RouteMeta {
    requiresAuth?: boolean;
    permission?: Permission;
  }
}

const message = () => import("./features/MessagePage.vue");

export function accessRedirect(
  authenticated: boolean,
  permissionAllowed: boolean,
  destination: string,
) {
  if (!authenticated) return { name: "signin", query: { return: destination } };
  if (!permissionAllowed) return { name: "forbidden" };
  return undefined;
}

export function demoRouter(session: ReturnType<typeof createSession>) {
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      { path: "/", component: () => import("./features/HomePage.vue") },
      {
        path: "/public",
        component: message,
        props: { endpoint: endpoints.public },
      },
      {
        path: "/protected",
        component: message,
        props: { endpoint: endpoints.protected },
        meta: { requiresAuth: true },
      },
      // UI guards complement backend authorization. See docs/adapting-identity-providers.md.
      {
        path: "/customer",
        component: message,
        props: { endpoint: endpoints.customer },
        meta: { requiresAuth: true, permission: "read:customer" },
      },
      {
        path: "/admin",
        component: message,
        props: { endpoint: endpoints.admin },
        meta: { requiresAuth: true, permission: "read:admin-messages" },
      },
      {
        path: "/profile",
        meta: { requiresAuth: true },
        component: () => import("./features/ProfilePage.vue"),
      },
      {
        path: "/playground",
        component: () => import("./features/PlaygroundPage.vue"),
      },
      {
        path: "/callback",
        component: () => import("./features/CallbackPage.vue"),
      },
      {
        path: "/signin",
        name: "signin",
        component: () => import("./features/SignInPage.vue"),
      },
      {
        path: "/forbidden",
        name: "forbidden",
        component: StatusPage,
        props: { title: "403 · Access denied" },
      },
      {
        path: "/:rest(.*)*",
        component: StatusPage,
        props: { title: "404 · Page not found" },
      },
    ],
  });
  router.beforeEach((to) => {
    if (!to.meta.requiresAuth) return;
    return accessRedirect(
      !!session.user.value,
      !to.meta.permission || session.allows(to.meta.permission),
      to.fullPath,
    );
  });
  return router;
}
