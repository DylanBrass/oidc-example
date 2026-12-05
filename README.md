# OAuth 2.0 and OpenID Connect reference

Three TypeScript SPAs and two REST APIs demonstrate hosted sign-in, Authorization Code with S256 PKCE, and permission-based authorization. Both backends require `OIDC_ACCESS_TOKEN_CHECK` to describe the trusted issuer’s access-token contract. The same builds support the documented Auth0 and Authentik token contracts. Verify that your issuer meets the selected contract before deploying. Deployments with separate identity endpoint hosts can add exact HTTPS browser connection origins with `OIDC_ENDPOINT_ORIGINS`. Local signed fixtures exercise both contracts. Start with the [Auth0 and Authentik connection guide](docs/testing-auth0-and-authentik.md) to set up the provider, choose the backend policy and verify sign-in and API access.

```sh
cp .env.example .env
# Set provider values and OIDC_ACCESS_TOKEN_CHECK in .env.
docker compose up --build
```

Open `http://localhost:3000`. Angular and Spring Boot are the defaults. To select a pair, set `FRONTEND` to `angular`, `vue`, or `react` and `BACKEND` to `spring-boot` or `aspnet-core` in `.env`, then rerun the command. The [deployment guide](docs/deployment/README.md) covers local development, environment variables and external production HTTPS.

- [Adapt the applications to an identity provider](docs/adapting-identity-providers.md) explains resource requests, token contracts, permission claims and localized source edits.
- [Configure provider permissions](docs/configuring-provider-permissions.md) shows how to define, group, assign and issue permissions for eight providers.
- [Migrate to direct role checks](docs/using-role-based-authorization.md) describes an optional source migration in all five applications. The shipped applications use permissions.
- [REST API](docs/rest-api.md), [architecture and UML](docs/architecture/README.md), [frontend comparison](docs/frontend-comparison/README.md), and [verification](docs/testing.md) explain the reference implementation.

The API Playground sends real requests. Try Public, Protected, Customer and Administration with each test account. Select bearer omission to send an anonymous request and observe a 401 on protected endpoints. Leave bearer attachment enabled and use an account without the required permission to observe a 403.

## Add a permission-protected feature

Suppose Reports requires `read:reports`. Register it with the provider and grant it only to authorized users. Add `READ_REPORTS: "read:reports"` to the `Permission` object in [Angular](frontends/angular/src/app/core/auth/permissions.ts), [Vue](frontends/vue/src/auth/permissions.ts), or [React](frontends/react/src/auth/permissions.ts). The type union updates automatically. Add the feature's GET operation to the API registry with `method: HttpMethod.GET`, `auth: true`, and the required permission as Playground metadata.

| SPA     | Register the route                                                                                                                                                                                                              | Show the menu link                                                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Angular | In [app.routes.ts](frontends/angular/src/app/app.routes.ts), set `canActivate: [requireAccess(Permission.READ_REPORTS)]` on the Reports route. Follow the Customer route's lazy loader and component with an external template. | Add `["/reports", "Reports", Permission.READ_REPORTS]` to [navigation.ts](frontends/angular/src/app/core/navigation.ts). The shell filters through `auth.hasPermission`. |
| Vue     | In [router.ts](frontends/vue/src/router.ts), add the Reports component with `meta: { requiresAuth: true, permission: Permission.READ_REPORTS }`.                                                                                | Add the link and permission to [navigation.ts](frontends/vue/src/navigation.ts). The shell checks `useSession().hasPermission`.                                          |
| React   | In [App.tsx](frontends/react/src/App.tsx), use `<RequireAccess permission={Permission.READ_REPORTS}><ReportsPage /></RequireAccess>`.                                                                                           | Add the link and permission to [navigation.ts](frontends/react/src/navigation.ts). The header uses the active SDK user and the same `can` predicate as the guard.        |

The page selects its own requests. Copy the Customer example for your framework and use the Reports endpoint as the protected operation. For a page control, call the same permission helper that filters links.

| Framework and example                                                                 | In the page                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Angular Customer](frontends/angular/src/app/features/customer/customer.component.ts) | Inject `ApiService` and call `toSignal(api.execute(endpoints.reports))` and `toSignal(api.execute(endpoints.public))` separately. Inject `AuthService` into a field, then call `auth.hasPermission(Permission.READ_REPORTS)` from a computed value or the template. |
| [Vue Customer](frontends/vue/src/features/CustomerPage.vue)                           | Call `useMessage(endpoints.reports)` and `useMessage(endpoints.public)` in `script setup`. Call `useSession()` in setup, then call `session.hasPermission(Permission.READ_REPORTS)` in a computed value for a conditional control.                                  |
| [React Customer](frontends/react/src/features/CustomerPage.tsx)                       | Call `useResponse(endpoints.reports)` and `useResponse(endpoints.public)` in the component. Read the SDK user with `useSession()` and use `can(user, Permission.READ_REPORTS)` for a control.                                                                       |

Routes choose pages and feature pages choose what data to load. The menu and guard can name the same permission because they share a single session and permission reader. Menu visibility and route protection improve the user experience. The server makes the authorization decision independently.

- **Spring Boot**. Add the GET action in the Presentation Layer and insert `.requestMatchers("/api/reports").hasAuthority("read:reports")` before the authenticated default in [SecurityConfig.java](backends/spring-boot/src/main/java/example/oidc/configuration/SecurityConfig.java).
- **ASP.NET Core**. Register `options.AddPolicy("ReadReports", p => p.RequireClaim("permissions", "read:reports"))` in [Program.cs](backends/aspnet-core/src/Program.cs) and add `[HttpGet("/api/reports")]` and `[Authorize(Policy = "ReadReports")]` to the action.

Test a direct URL and the real API with no token, a valid token lacking the permission, and a valid token holding it. On access-token expiry Angular clears the session and opens Sign In, including from public pages. Vue and React re-evaluate the current protected page. The SPA endpoint registry uses GET. To add a write operation, add its verb and implement its body, media type, validation, and independent authorization in the client and API.
