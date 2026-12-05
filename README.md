# OAuth 2.0 and OpenID Connect reference

Three TypeScript SPAs and two REST APIs demonstrate hosted sign-in, Authorization Code with S256 PKCE, and permission-based authorization. The reference targets an Auth0 custom API and uses one signed JWT access-token contract. Deployments with separate identity endpoint hosts can add exact HTTPS browser connection origins with `OIDC_ENDPOINT_ORIGINS`. Local fixtures exercise that contract. Consult the provider guides before deploying to a live tenant.

```sh
cp .env.example .env
# Set your provider values in .env.
docker compose up --build
```

Open `http://localhost:3000`. Angular and Spring Boot are the defaults. To choose a different pair, set `FRONTEND=vue` or `react` and `BACKEND=aspnet-core` or `spring-boot` in the same `.env` and rerun the command. The [deployment guide](docs/deployment/README.md) covers local development, environment variables and external production HTTPS.

- [Adapt the applications to an identity provider](docs/adapting-identity-providers.md) explains resource requests, token contracts, permission claims and localized source edits.
- [Configure provider permissions](docs/configuring-provider-permissions.md) shows how to define, group, assign and issue permissions for eight providers.
- [Migrate to direct role checks](docs/using-role-based-authorization.md) describes an optional source migration in all five applications. The shipped applications use permissions.
- [REST API](docs/rest-api.md), [architecture and UML](docs/architecture/README.md), [frontend comparison](docs/frontend-comparison/README.md), and [verification](docs/testing.md) explain the reference implementation.

The API Playground sends real requests. Try Public, Protected, Customer and Administration as an ordinary user, with each permission independently, and with both. The bearer checkbox demonstrates 401 for a protected request without a token and 403 for a valid token missing the required permission.

## Add a permission-protected feature

For a Reports page with `read:reports`, register that action with the provider and issue it in the access-token permissions array. Extend the permission types for the frontend API registry and the UI independently.

| Application | Change |
|---|---|
| Angular | Add a route in [app.routes.ts](frontends/angular/src/app/app.routes.ts) with `canActivate: [requirePermission("read:reports")]` and `data: { protected: true, permission: "read:reports" }` for session changes. |
| Vue | Add a route in [router.ts](frontends/vue/src/router.ts) with `meta: { requiresAuth: true, permission: "read:reports" }`. |
| React | Wrap the page element in `<RequireAccess permission="read:reports">` in [App.tsx](frontends/react/src/App.tsx). |
| Spring Boot | Add `GET /api/reports` to a controller and `.requestMatchers("/api/reports").hasAuthority("read:reports")` in [SecurityConfig](backends/spring-boot/src/main/java/example/oidc/configuration/SecurityConfig.java) before the authenticated default. |
| ASP.NET Core | Register `options.AddPolicy("ReadReports", p => p.RequireClaim("permissions", "read:reports"))` in [Program.cs](backends/aspnet-core/src/Program.cs). Add the controller action with `[HttpGet("/api/reports")]` and `[Authorize(Policy = "ReadReports")]`. |

Add a navigation link only for authorized sessions. Add the new API call to the appropriate endpoint registry if the page or Playground needs it. Test the route and the REST endpoint independently with an absent bearer, a valid bearer without the action, and a bearer with the action. The backend makes the authorization decision.
