# Optional migration to direct role checks

The shipped application enforces permissions. The examples below describe a source migration if a client chooses direct role checks. They are documented alternatives and have not been executed as a separate implementation. For token issuance see [configure provider permissions](configuring-provider-permissions.md). For provider-specific claims, audiences and token purpose see [adapt an identity provider](adapting-identity-providers.md).

A role groups capabilities or users, a permission authorizes an action, and an OAuth scope expresses delegated access. For this example, Customer grants `read:customer` and Administrator grants `read:admin-messages`. The grants are independent and a user may have both. Grouping permissions into provider roles and enforcing permissions in the application is a normal RBAC design. Direct role checks are a different enforcement choice within that design.

Permission checks let new roles reuse an existing action without an application release and support least privilege. Consider direct role checks when the client requires them, the provider can only supply suitable role or group claims, or a small project has stable, coarse roles. A provider change alone rarely requires migrating. Check whether the provider can emit the effective permissions, or whether a small explicit mapping preserves a better action model. Direct checks tie the endpoints to role names. Adding a role with existing capabilities may require an application change. Verify which tenant and application owns each role and its meaning. A broad group or an OAuth scope does not inherently grant an application role.

## 1. Verify the access-token role contract

**What and when.** Use a top-level, case-sensitive string array of application roles only when the provider can establish its provenance. The existing signed access token might carry `{"permissions":["read:customer"]}`. The alternative carries `{"roles":["Customer"]}`, or `{"roles":["Customer","Administrator"]}` for both. An issuer may choose a different claim name. Rename only a flat claim with equivalent trusted values. For a nested claim, use the [application-scoped extraction examples](adapting-identity-providers.md#3-read-the-permissions-the-provider-actually-issues) and translate only the two trusted app roles into the two role names. Never grant Administrator because of a global group.

**Verify.** Inspect real access tokens for each assignment, then verify ID token substitution still returns 401. The steps below change authorization only. Keep audience, issuer, signing, lifetime, supported types, token-purpose checks, trusted endpoint origins, PKCE, SDKs and JOSE as configured. Keep existing endpoint paths, HTTP clients, controllers' business calls and deployment.

## 2. Update the frontends

**What and why.** Read exact role names for route and navigation usability. A missing, scalar or mixed claim grants zero roles. SDK-based sign-in, return-path checks and session restoration continue as before. Make these edits when the API also enforces the corresponding role policy.

**Where and how.** Replace the current `can(user, permission)` extractor with the following in [Angular token.ts](../frontends/angular/src/app/core/auth/token.ts), [Vue token.ts](../frontends/vue/src/auth/token.ts), and [React token.ts](../frontends/react/src/auth/token.ts). Use `SessionUser` in the Angular signature and the existing SDK `User` type in Vue and React.

```ts
// Before, in can()
return claimStrings(decodeSelected(bearer(user)).permissions).includes(permission);

// After, in hasRole()
export type AppRole = "Customer" | "Administrator";
export function hasRole(user: User | null | undefined, role: AppRole): boolean {
  return claimStrings(decodeSelected(bearer(user)).roles).includes(role);
}
```

Replace the profile's `permissions` projection with the exact known roles checked by `hasRole`, update its label and keep its other SDK profile data. Remove the permission import once unused. In each `api/endpoints.ts` change only the explanatory Playground field from `permission` to `role`; update consumers that display the field. Keep it independent from UI routing.

### Angular

Change [access.guard.ts](../frontends/angular/src/app/core/auth/access.guard.ts) from `requireAccess(permission?: Permission)` to a role guard. Retain the same internal redirect on anonymous navigation and access denied display. Replace the call to `session.allows(permission)` with the extractor and export the new role factory.

```ts
import { hasRole, type AppRole } from "./token";

// Keep existing Angular DI, Router and SessionService imports.
function requireAccess(role?: AppRole): CanActivateFn {
  return (_route, state) => {
    const { user } = inject(SessionService);
    const router = inject(Router);
    if (!user()) {
      return router.createUrlTree(["/signin"], { queryParams: { return: state.url } });
    }
    return !role || hasRole(user(), role) || router.createUrlTree(["/forbidden"]);
  };
}

export const requireAuth = requireAccess();
export const requireRole = (role: AppRole) => requireAccess(role);
```

In [app.routes.ts](../frontends/angular/src/app/app.routes.ts) change both the guard and route data. Keep the existing loader and endpoint prop. The shell rechecks route data on session change.

```ts
// Before: canActivate: [requirePermission("read:customer")]
{ path: "customer", data: { endpoint: endpoints.customer, protected: true, role: "Customer" },
  canActivate: [requireRole("Customer")], loadComponent: message },
{ path: "admin", data: { endpoint: endpoints.admin, protected: true, role: "Administrator" },
  canActivate: [requireRole("Administrator")], loadComponent: message },
```

In [shell.component.ts](../frontends/angular/src/app/layout/shell/shell.component.ts), replace `this.session.allows(requirement)` with `hasRole(this.session.user(), requirement)`, and use `data["role"]` and the same predicate for the active-route recheck. Replace the two permission navigation entries in [navigation.ts](../frontends/angular/src/app/core/navigation.ts) with `"Customer"` and `"Administrator"`. Existing external templates and styles can remain if the display labels already fit. Update the profile template to list roles.

### Vue

In [session.ts](../frontends/vue/src/auth/session.ts), keep the SDK events and change `allows: (permission: Permission) => can(user.value, permission)` to `hasRole: (role: AppRole) => hasRole(user.value, role)`, importing both from `./token`. In [router.ts](../frontends/vue/src/router.ts), import the type and change `RouteMeta.permission?: Permission` to `role?: AppRole`. Keep the `requiresAuth` gate and pass `!to.meta.role || session.hasRole(to.meta.role)` into `accessRedirect`.

```ts
// Before: meta: { requiresAuth: true, permission: "read:customer" }
// Customer and Administrator route objects:
{ path: "/customer", component: message, props: { endpoint: endpoints.customer },
  meta: { requiresAuth: true, role: "Customer" } },
{ path: "/admin", component: message, props: { endpoint: endpoints.admin },
  meta: { requiresAuth: true, role: "Administrator" } },
```

In [App.vue](../frontends/vue/src/App.vue), update `visibleLinks` and the active-route watcher to use `session.hasRole` and `route.meta.role`. Change the two protected entries in [navigation.ts](../frontends/vue/src/navigation.ts) to the corresponding role names.

### React

In [RequireAccess.tsx](../frontends/react/src/auth/RequireAccess.tsx), change `permission?: Permission` to `role?: AppRole`, use `role && !hasRole(user, role)` after the native `useAuth()` loading and session checks, and display the required role in the forbidden message. Keep the sign-in action and safe local path.

```tsx
{/* Before: <RequireAccess permission="read:customer"> */}
<Route path="customer" element={
  <RequireAccess role="Customer"><MessagePage endpoint={endpoints.customer} /></RequireAccess>
} />
<Route path="admin" element={
  <RequireAccess role="Administrator"><MessagePage endpoint={endpoints.admin} /></RequireAccess>
} />
```

In [App.tsx](../frontends/react/src/App.tsx), change the two route elements and the header filter to `hasRole(user, requirement)`. Update [navigation.ts](../frontends/react/src/navigation.ts) to the role names. Keep the existing `AuthProvider`, loading check and API request cancellation.

**Verify all three.** Open each direct URL while signed out and while the session restores. Check that the return path survives sign-in, and check links and forbidden states for both single-role accounts and the dual-role account. Send the same requests from Playground to ensure the API makes its own decision.

## 3. Update the backends

**What and why.** Replace the two permission policies with role checks. Keep authenticated-only and anonymous rules and the exact same JWT validation. Apply this edit only after confirming that the access-token issuer provides these case-sensitive app roles.

### Spring Boot

In [SecurityConfig.java](../backends/spring-boot/src/main/java/example/oidc/configuration/SecurityConfig.java), change the converter, strict shape gate, and route rules together.

```java
// Before: permissions.setAuthoritiesClaimName("permissions");
//         permissions.setAuthorityPrefix("");
JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();
roles.setAuthoritiesClaimName("roles");
roles.setAuthorityPrefix("ROLE_");
jwtAuthentication.setJwtGrantedAuthoritiesConverter(jwt ->
    jwt.getClaims().get("roles") instanceof Collection<?> values
        && values.stream().allMatch(String.class::isInstance)
            ? roles.convert(jwt) : List.of());

// In authorizeHttpRequests, replace the two hasAuthority calls.
.requestMatchers("/api/messages/protected/customer").hasRole("Customer")
.requestMatchers("/api/messages/admin").hasRole("Administrator")
```

Use `java.util.List` if not already imported. `hasRole("Customer")` expects authority `ROLE_Customer`. Set the prefix in the converter only and use unprefixed provider values. Remove the permission constants class if no longer referenced. Keep [JwtConfiguration](../backends/spring-boot/src/main/java/example/oidc/configuration/JwtConfiguration.java) and its native-backed validators.

### ASP.NET Core

In [Program.cs](../backends/aspnet-core/src/Program.cs), keep `MapInboundClaims = false` and set `RoleClaimType = "roles"` inside the existing `TokenValidationParameters`. Remove just the two named permission policies and leave `builder.Services.AddAuthorization()` plus controller-level default enforcement. In [JwtPolicy.cs](../backends/aspnet-core/src/Configuration/JwtPolicy.cs), use the same raw array shape check and cleanup for `roles` instead of `permissions`. This removes malformed role claims and case aliases before authorization. Native role matching then checks case-sensitive role values.

```csharp
// Before: [Authorize(Policy = "ReadCustomer")]
[Authorize(Roles = "Customer")]
// Before: [Authorize(Policy = "ReadAdminMessages")]
[Authorize(Roles = "Administrator")]
```

Apply each attribute to its respective endpoint in [MessagesController.cs](../backends/aspnet-core/src/PresentationLayer/MessagesController.cs). Keep `[Authorize]` for authenticated-only and `[AllowAnonymous]` for public methods.

## 4. Verify and maintain the new policy

| Session | Protected page/API | Customer page/API | Administrator page/API |
|---|---|---|---|
| Anonymous | Sign in / 401 | Sign in / 401 | Sign in / 401 |
| Authenticated, no roles | Allowed / 200 | Forbidden / 403 | Forbidden / 403 |
| Customer only | Allowed / 200 | Allowed / 200 | Forbidden / 403 |
| Administrator only | Allowed / 200 | Forbidden / 403 | Allowed / 200 |
| Both | Allowed / 200 | Allowed / 200 | Allowed / 200 |

Public routes remain available for every row. Update the signed and browser tests to cover these roles, wrong case, unknown roles, malformed and missing arrays, and URL navigation during restoration. Keep negative JWT tests including ID-token substitution, wrong resource, expiry, disallowed algorithm and bad signature. A valid token with insufficient authorization gets 403. An absent or invalid bearer receives 401 on a protected endpoint.

For another protected page add an explicit `requireRole` guard in Angular, a `requiresAuth/role` route in Vue or a `RequireAccess role` in React and decide its navigation visibility. Add a controller method and a matching `hasRole` rule in Spring or an `[Authorize(Roles = "...")]` attribute in .NET. Add test users with and without that grant. The browser does not enforce API security. Reissue tokens after assignment changes and confirm the new claims. Previously issued self-contained JWTs may remain valid until expiry.
