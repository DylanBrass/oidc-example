# Deployment and configuration

Use Docker Engine with BuildKit and Docker Compose. Copy the root [environment template](../../.env.example), fill the public client settings from [provider setup](../configuring-provider-permissions.md#auth0), and start the selected pair.

```sh
cp .env.example .env
# Edit .env before starting the application.
docker compose up --build
```

| Setting | Purpose |
|---|---|
| `FRONTEND` | `angular` (default), `vue`, or `react`. |
| `BACKEND` | `spring-boot` (default) or `aspnet-core`. |
| `APP_PUBLIC_URL` | Exact SPA origin. Defaults to `http://localhost:3000`. Use HTTPS outside loopback development. |
| `OIDC_ISSUER` | Exact trusted HTTPS discovery issuer. Keep the issuer's trailing slash if present. |
| `OIDC_ENDPOINT_ORIGINS` | Optional space-separated exact HTTPS origins for provider endpoints hosted away from the issuer. Shared by the SPA build, Nginx CSP and backend egress checks. |
| `OIDC_CLIENT_ID` | Public SPA client identifier. |
| `OIDC_AUDIENCE` | Dedicated API resource audience, distinct from the OIDC client identifier. |
| `OIDC_SCOPES` | Space-separated scopes including `openid`. Default is `openid profile email`. |

Invalid component selections fail image resolution or Dockerfile/context loading. The Compose file passes public frontend values at build time. Issuer, client, audience and optional endpoint origins go to backend containers at runtime. The backend shares an internal network with Nginx and has no published port. Nginx serves the SPA on container port 8080, published at `127.0.0.1:3000`. It handles SPA fallback and forwards `/api/` separately. When switching providers, sign out, update `.env` and run `docker compose up --build --force-recreate`.

## Native development

Use Node.js 24 for the SPA, Java 21 and the Gradle wrapper for Spring, or the pinned .NET SDK. From the repository root, export the values from your own trusted `.env`.

```sh
set -a
. ./.env
set +a
(cd backends/spring-boot && ./gradlew bootRun)
# Or use ASP.NET Core.
(cd backends/aspnet-core && ASPNETCORE_URLS=http://localhost:8080 dotnet run --project src)
```

Run `npm ci && npm run dev` in one frontend directory. The development server proxies API requests to port 8080. The public configuration is validated during the frontend build. The small [build helper](../../frontends/build-config.mjs) supplies the Angular CLI environment file or Vite public variables and validates the issuer and optional endpoint origins before writing Nginx CSP configuration. No client secret belongs in frontend configuration.

## Production HTTPS

Use an existing HTTPS ingress, load balancer, or host reverse proxy. Set `APP_PUBLIC_URL` to the public HTTPS origin and register its exact callback and logout return URLs. Route the entire origin to the Nginx frontend while preserving its CSP and cache-control. A host proxy can use port 3000 on loopback. If ingress is remote, use a private path to the frontend and restrict ingress to the trusted termination service. Preserve the private backend network.

Verify a deep link, `/api/health`, `/api/info`, login, logout and protected API responses. Use `docker compose ps` and `docker compose logs` for troubleshooting. The SPA stores tokens in session storage for tab-scoped restoration. JavaScript running on that origin can access them. Keep dependencies trusted and token lifetimes short. [Browser OAuth security considerations](https://www.rfc-editor.org/rfc/rfc10017.html#section-5)
