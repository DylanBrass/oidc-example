import { inject } from "@angular/core";
import { Router, type CanActivateFn } from "@angular/router";
import type { Permission } from "../api/endpoints";
import { SessionService } from "./session.service";

export function requireAccess(permission?: Permission): CanActivateFn {
  return (_route, state) => {
    const session = inject(SessionService);
    const router = inject(Router);
    if (!session.user())
      return router.createUrlTree(["/signin"], {
        queryParams: { return: state.url },
      });
    return (
      !permission ||
      session.allows(permission) ||
      router.createUrlTree(["/forbidden"])
    );
  };
}

export const requireAuth = requireAccess();
export const requirePermission = (permission: Permission) =>
  requireAccess(permission);
