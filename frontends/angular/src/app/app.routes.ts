import type { Routes } from "@angular/router";
import { endpoints } from "./core/api/endpoints";
import { requireAuth, requirePermission } from "./core/auth/access.guard";

const message = () =>
  import("./features/message/message.component").then(
    ({ MessagePage }) => MessagePage,
  );

export const routes: Routes = [
  {
    path: "",
    loadComponent: () =>
      import("./features/home/home.component").then(
        (module) => module.HomePage,
      ),
  },
  {
    path: "public",
    data: { endpoint: endpoints.public },
    loadComponent: message,
  },
  {
    path: "protected",
    data: { endpoint: endpoints.protected, protected: true },
    canActivate: [requireAuth],
    loadComponent: message,
  },
  // UI guards complement backend authorization. See docs/adapting-identity-providers.md.
  {
    path: "customer",
    data: {
      endpoint: endpoints.customer,
      protected: true,
      permission: "read:customer",
    },
    canActivate: [requirePermission("read:customer")],
    loadComponent: message,
  },
  {
    path: "admin",
    data: {
      endpoint: endpoints.admin,
      protected: true,
      permission: "read:admin-messages",
    },
    canActivate: [requirePermission("read:admin-messages")],
    loadComponent: message,
  },
  {
    path: "profile",
    data: { protected: true },
    canActivate: [requireAuth],
    loadComponent: () =>
      import("./features/profile/profile.component").then(
        (module) => module.ProfilePage,
      ),
  },
  {
    path: "playground",
    loadComponent: () =>
      import("./features/playground/playground.component").then(
        (module) => module.PlaygroundPage,
      ),
  },
  {
    path: "callback",
    loadComponent: () =>
      import("./features/callback/callback.component").then(
        (module) => module.CallbackPage,
      ),
  },
  {
    path: "signin",
    loadComponent: () =>
      import("./features/signin/signin.component").then(
        (module) => module.SignInPage,
      ),
  },
  {
    path: "forbidden",
    data: { title: "403 · Access denied" },
    loadComponent: () =>
      import("./features/status/status.component").then(
        (module) => module.StatusPage,
      ),
  },
  {
    path: "**",
    data: { title: "404 · Page not found" },
    loadComponent: () =>
      import("./features/status/status.component").then(
        (module) => module.StatusPage,
      ),
  },
];
