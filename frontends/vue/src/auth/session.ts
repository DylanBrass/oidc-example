import { inject, shallowReadonly, shallowRef, type InjectionKey } from "vue";
import type { User } from "oidc-client-ts";
import type { PublicConfig } from "../config";
import { beginSignIn, returnPath, signOut, VerifiedUserManager } from "./oidc";
import { can } from "./token";
import type { Permission } from "../api/endpoints";

export function createSession(config: PublicConfig) {
  const manager = new VerifiedUserManager(config);
  const user = shallowRef<User | null>(null);
  const disposers = [
    manager.events.addUserLoaded((value) => {
      user.value = value.expired === false ? value : null;
    }),
    manager.events.addUserUnloaded(() => {
      user.value = null;
    }),
    manager.events.addAccessTokenExpired(() => manager.removeUser()),
  ];

  return {
    user: shallowReadonly(user),
    config,
    async restore() {
      await manager.getUser(true);
    },
    async finish() {
      const result = await manager.signinRedirectCallback();
      return returnPath(result.state);
    },
    login: (path: string) => beginSignIn(manager, config, path),
    logout: () => signOut(manager, config),
    allows: (permission: Permission) => can(user.value, permission),
    dispose: () => disposers.forEach((dispose) => dispose()),
  };
}

export const sessionKey: InjectionKey<ReturnType<typeof createSession>> =
  Symbol("session");

export function useSession() {
  const session = inject(sessionKey);
  if (!session) throw new Error("Missing session provider.");
  return session;
}
