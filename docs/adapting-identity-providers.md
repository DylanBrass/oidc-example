# Adapt the applications to an identity provider

The reference configuration targets Auth0 with a custom API, RS256, and RBAC permissions in the access token. Local signed fixtures exercise the shipped policy and the documented alternate backend methods. For the owner’s live observations and their limits, see the [Auth0 and Authentik connection guide](testing-auth0-and-authentik.md). Standard OIDC discovery and sign-in can work even when the provider's access-token format, API audience, permission claims, or logout require changes. RFC 9068 is optional. This API accepts signed JWTs, so opaque tokens and introspection are outside the example.

A **role** groups users or capabilities. A **permission** grants an application action, such as `read:customer`. An **OAuth scope** describes delegated access requested by a client and granted by an authorization server. A client asking for a scope does not automatically give a user an application permission. Keep the existing permission checks when switching providers. See [provider-side setup](configuring-provider-permissions.md) to issue the expected claim or [direct role checks](using-role-based-authorization.md) if the client's policy requires them.

## 1. Select the deployment and inspect what it issues

Sign out of the old provider. Choose the applications, then copy the root template and set the new public values. The issuer must match discovery exactly, including any trailing slash. For the shipped token-purpose policy, reserve a dedicated API audience distinct from OIDC client identifiers in the issuer's trust domain. Equal configured values are valid, but a shared-audience token receives 401 with the shipped policy.

```dotenv
FRONTEND=angular
BACKEND=spring-boot
APP_PUBLIC_URL=http://localhost:3000
OIDC_ISSUER=https://identity.example.com/
OIDC_CLIENT_ID=example-spa
OIDC_AUDIENCE=https://api.example.com
OIDC_SCOPES="openid profile email"
```

Use the provider's documented discovery URL and check `issuer`, `authorization_endpoint`, `token_endpoint`, `jwks_uri`, `userinfo_endpoint` when used, and `end_session_endpoint` when available. Inspect the authorization code exchange locally in the browser's Network panel. Its `access_token` goes to the REST API as a bearer. Its `id_token` establishes the SPA session. An application session identifier is a separate credential. Keep all bearer tokens private, including in browser export files, shell history, screenshots, and logs.

For local inspection only, save this short script outside the repository. It reads input without echo and performs no verification.

```python
import base64
import getpass
import json

header, payload, signature = getpass.getpass("JWT: ").strip().split(".")
for segment in (header, payload):
    padded = segment + "=" * (-len(segment) % 4)
    print(json.dumps(json.loads(base64.urlsafe_b64decode(padded)), indent=2))
```

Fictional access-token fragments:

```json
{"alg":"RS256","typ":"JWT","kid":"example-key"}
```

```json
{"iss":"https://identity.example.com/","sub":"user-123","aud":"https://api.example.com","iat":1780000000,"exp":1780003600,"permissions":["read:customer"]}
```

An ID token would ordinarily have `"aud":"example-spa"` and a nonce. Compare both actual tokens. Inspect `alg`, optional `typ`, `iss`, all `aud` values, `exp`, applicable `nbf`, `sub`, scopes, permissions, and any client or purpose claims required by the provider. A decoded claim or a successful sign-in proves neither authenticity nor an issuer guarantee. The SPA validates the ID token with its OIDC integration and reads the decoded access-token permissions for navigation. The API independently validates the access token.

If the provider already meets the contract, the configured HTTPS endpoint policy, the authorization request and standard logout behavior, edit only `.env`, rebuild and recreate the containers. Otherwise apply the relevant edits below. Keep the SDKs, controllers, and business services.

## 2. Request the resource using one mechanism

**What and when.** Change the request only when provider documentation or the token shows the current request selects the wrong resource. The baseline uses the API identifier with Auth0's `audience` parameter. A server that supports RFC 8707 may use `resource`; Entra v2 uses an API-specific delegated scope.

**Where and how.** In `oidcSettings`, replace the relevant property. Use `customParamsCodeRequest` only if the server requires the resource again in the code exchange. Leave the callback URI, PKCE, state and nonce handling intact. [Angular settings](../frontends/angular/src/app/core/auth/oidc.ts) · [Vue settings](../frontends/vue/src/auth/oidc.ts) · [React settings](../frontends/react/src/auth/oidc.ts) · [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707.html)

```ts
// Angular 22.0.3, inside the returned OpenIdConfiguration
customParamsAuthRequest: { audience: config.audience }, // current
customParamsAuthRequest: { resource: config.audience }, // alternative

// Vue and React, inside the returned UserManagerSettings (oidc-client-ts 3.5.0)
extraQueryParams: { audience: config.audience }, // current
resource: config.audience, // alternative; remove extraQueryParams above
```

For a scope-only provider, remove the resource-request property and put the documented API scope in `OIDC_SCOPES`. The expected `OIDC_AUDIENCE` comes from the resource registration and provider contract, not from the token request parameter name or the SPA registration. **Verify** that the API token has the intended audience and that a token for another API receives 401.

## 3. Read the permissions the provider actually issues

**What and when.** Keep the default claim when the issuer already emits the expected top-level string array. Rename it only when the values already mean the same permissions. For groups or roles, explicitly translate grants belonging to this application and tenant. Unknown values must confer no permissions.

**Where and how.** Change the claim in `can` in [Angular](../frontends/angular/src/app/core/auth/token.ts), [Vue](../frontends/vue/src/auth/token.ts), and [React](../frontends/react/src/auth/token.ts). Change the guarded converter in Spring's [SecurityConfig](../backends/spring-boot/src/main/java/example/oidc/configuration/SecurityConfig.java) and change both the [JWT shape check](../backends/aspnet-core/src/Configuration/JwtPolicy.cs) and [native policies](../backends/aspnet-core/src/Program.cs) in .NET. Keep the routes, requested authorities, and REST endpoints.

```ts
// In each can(), use the same existing claimStrings decoder.
claimStrings(decodeSelected(bearer(user)).permissions).includes(permission);
// If the access token has a literal namespaced key:
claimStrings(decodeSelected(bearer(user))["https://app.example.com/permissions"]).includes(permission);
```

```java
// Spring SecurityConfig, use the same literal in the shape gate.
permissions.setAuthoritiesClaimName("permissions"); // before
permissions.setAuthoritiesClaimName("https://app.example.com/permissions"); // after
// Keep setAuthorityPrefix("") and existing hasAuthority checks.
```

```csharp
// Program.cs, inside AddAuthorization
options.AddPolicy("ReadCustomer", p => p.RequireClaim("permissions", "read:customer"));
// Change both policies and all "permissions" occurrences in JwtPolicy.Events together.
options.AddPolicy("ReadCustomer", p =>
    p.RequireClaim("https://app.example.com/permissions", "read:customer"));
```

If the issuer emits `{"groups":["demo-customers","unrelated-admin"]}`, use an explicit mapping instead of a rename. In a TypeScript `can`, replace the permission expression with:

```ts
const groups = claimStrings(decodeSelected(bearer(user)).groups);
return (permission === "read:customer" && groups.includes("demo-customers"))
    || (permission === "read:admin-messages" && groups.includes("demo-administrators"));
```

In Spring replace the `setJwtGrantedAuthoritiesConverter` lambda. Native signature and standard claims validation still precede this converter. Import `java.util.ArrayList`, `org.springframework.security.core.GrantedAuthority`, and `org.springframework.security.core.authority.SimpleGrantedAuthority`.

```java
jwtAuthentication.setJwtGrantedAuthoritiesConverter(jwt -> {
  List<GrantedAuthority> granted = new ArrayList<>();
  if (!(jwt.getClaims().get("groups") instanceof Collection<?> groups)
      || !groups.stream().allMatch(String.class::isInstance)) return granted;
  if (groups.contains("demo-customers")) granted.add(new SimpleGrantedAuthority("read:customer"));
  if (groups.contains("demo-administrators")) granted.add(new SimpleGrantedAuthority("read:admin-messages"));
  return granted;
});
```

In .NET keep the native `RequireClaim` policies and substitute this for the permissions shape block in `OnTokenValidated`, using the existing parsed `payload`. Add `using System.Security.Claims;`. Remove all incoming permission claims before adding derived claims, including case variants matched by native claim policy lookup.

```csharp
var identity = (ClaimsIdentity)context.Principal!.Identity!;
foreach (var claim in identity.FindAll("permissions").ToArray())
    identity.RemoveClaim(claim);
if (payload.RootElement.TryGetProperty("groups", out var groups) &&
    groups.ValueKind == JsonValueKind.Array &&
    groups.EnumerateArray().All(group => group.ValueKind == JsonValueKind.String))
{
    var names = groups.EnumerateArray().Select(group => group.GetString()).ToHashSet(StringComparer.Ordinal);
    if (names.Contains("demo-customers")) identity.AddClaim(new Claim("permissions", "read:customer"));
    if (names.Contains("demo-administrators")) identity.AddClaim(new Claim("permissions", "read:admin-messages"));
}
```

**Verify.** Test both groups separately, both combined, unrelated groups, mixed arrays, wrong case, scalars and missing claims. Where the SPA remains on `permissions` because the issuer can emit them natively, keep its existing extractor. Use the access token for the UI as well as the API, never an ID-token group claim.

## 4. Keep mutually exclusive API token validation

**What and why.** Keep native signature, issuer, audience, timestamp and supported-type checks. The issuer must guarantee that only this API's access tokens can satisfy the audience policy. An ID token with the SPA audience is rejected, even if signed by the same key and carrying the same permissions. A token that includes both the API and SPA audiences is rejected. Auth0 can include its UserInfo audience along with a custom API audience. Other co-audiences are safe only under the documented issuer guarantee for this deployment. Treat `typ`, `uid`, `azp`, or `scope` alone as insufficient proof. [RFC 8725 §§3.8–3.12](https://www.rfc-editor.org/rfc/rfc8725.html#section-3.12)

**Where and how.** Spring's [application.yml](../backends/spring-boot/src/main/resources/application.yml) binds the native issuer, audience and algorithm properties. [JwtConfiguration.decoder](../backends/spring-boot/src/main/java/example/oidc/configuration/JwtConfiguration.java) reads those properties and binds the HTTPS discovery document to the issuer before passing its HTTPS JWKS URI to Nimbus. Spring Security 7.2's native issuer discovery checks the exact metadata issuer and requires a key URI. It can pass an HTTP key URI to its transport. The decoder builder's transport hook uses `RestOperations`. The reference keeps a small HTTPS metadata check using `RestClient`, then lets Nimbus fetch and cache keys, handle rotation, and validate signatures and supported types. Decoder initialization stays lazy so anonymous requests remain available if the issuer is unavailable. [Spring Security 7.2 discovery source](https://github.com/spring-projects/spring-security/blob/7.2.0/oauth2/oauth2-jose/src/main/java/org/springframework/security/oauth2/jwt/JwtDecoderProviderConfigurationUtils.java) · [Nimbus decoder source](https://github.com/spring-projects/spring-security/blob/7.2.0/oauth2/oauth2-jose/src/main/java/org/springframework/security/oauth2/jwt/NimbusJwtDecoder.java) The custom bean composes native issuer, audience and timestamp validators with expiry presence, a nonblank subject, and exclusion of the SPA audience. In [.NET Program.cs](../backends/aspnet-core/src/Program.cs), `Authority`, `Audience` and `TokenValidationParameters` enforce exact issuer and audience, signed tokens, required expiry, lifetime including applicable `nbf`, algorithm and supported type. [JwtPolicy.Events](../backends/aspnet-core/src/Configuration/JwtPolicy.cs) adds the subject and mixed-audience rules. Both use 30 seconds of lifetime tolerance and accept absent `typ`, `JWT`, `at+jwt`, and `application/at+jwt`. Neither requires `client_id` or `jti` for ordinary JWTs. The conservative SPA-audience exclusion remains because the reference has no live tenant evidence for a broader issuer contract. Auth0 documents that the ID-token audience is the application and the access-token audience includes the target API. A custom API access token can also list UserInfo. [Auth0 ID tokens](https://auth0.com/docs/secure/tokens/id-tokens) · [Auth0 access token validation](https://auth0.com/docs/secure/tokens/access-tokens/validate-access-tokens)

The deployment settings in Spring's YAML and the central validators are intentionally separate. The YAML binds the values, and the guarded decoder supplies the native checks and transport.

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: ${OIDC_ISSUER:https://identity.example.invalid/}
          audiences: ${OIDC_AUDIENCE:https://api.example.invalid}
          jws-algorithms: RS256
demo:
  client-id: ${OIDC_CLIENT_ID:demo-spa}
```

```java
JwtTimestampValidator lifetime = new JwtTimestampValidator(Duration.ofSeconds(30));
lifetime.setAllowEmptyExpiryClaim(false);
decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
    new JwtIssuerValidator(issuer), new JwtAudienceValidator(jwt.getAudiences().getFirst()), lifetime,
    new JwtClaimValidator<>("sub", value -> value instanceof String subject && !subject.isBlank()),
    accessTokenValidator(clientId)));
```

In .NET the equivalent lifetime and algorithm settings are part of the existing JWT Bearer options. Keep the exact issuer validator, type filter and trusted backchannel configured alongside them.

```csharp
options.Authority = settings.Issuer;
options.Audience = settings.Audience;
options.MapInboundClaims = false;
// Inside the existing TokenValidationParameters initializer:
ValidateIssuer = true,
ValidateAudience = true,
IgnoreTrailingSlashWhenValidatingAudience = false,
ValidateLifetime = true,
RequireExpirationTime = true,
RequireSignedTokens = true,
ValidateIssuerSigningKey = true,
ValidAlgorithms = ["RS256"],
ClockSkew = TimeSpan.FromSeconds(30)
```

The dedicated-audience rule lives in `JwtConfiguration.accessTokenValidator(String)` and `JwtPolicy.IsAccessToken(JsonWebToken, JsonElement, string)`. Equal audience and client ID are valid configuration values. A token carrying the shared value fails the shipped policy with 401 even when sign-in succeeds. Replace only the relevant method when the issuer can guarantee a different mutually exclusive contract. The [connection guide](testing-auth0-and-authentik.md#authentik-2025102-with-a-dedicated-shared-audience-contract) contains both complete before/after methods and how to restore the defaults.

**When.** If a provider requires another mutually exclusive token-purpose rule, adapt that method and retain the native validation chain. Do not overwrite the standard validators. A provider issuing only client-audience JWTs needs a separately established API binding and documented purpose discriminator. If you cannot establish both, stop the JWT-only integration. The Cognito recipe below provides a concrete additional predicate.

## 5. Adapt trusted endpoints, algorithms, and logout

**Where and when.** Check `trustedEndpoint` in [Angular](../frontends/angular/src/app/core/auth/endpoint-policy.ts), [Vue](../frontends/vue/src/auth/endpoint-policy.ts), and [React](../frontends/react/src/auth/endpoint-policy.ts) for the HTTPS requirement. On the server, [Spring’s JWT configuration](../backends/spring-boot/src/main/java/example/oidc/configuration/JwtConfiguration.java) checks the discovery issuer and the initial JWKS URL. [.NET JWT Bearer](../backends/aspnet-core/src/Program.cs) requires HTTPS metadata and HTTPS signing-key requests. Its [discovery check](../backends/aspnet-core/src/Configuration/DiscoveryIssuerCheck.cs) verifies the exact metadata issuer before the document can select keys.

**How.** The configured issuer supplies trusted HTTPS endpoint URLs through discovery, including endpoints hosted elsewhere. For split origins, add the provider's browser connection destinations to `OIDC_ENDPOINT_ORIGINS`. The [build helper](../frontends/build-config.mjs) uses this setting only for Nginx and Vite development `connect-src`. The setting is neither shipped in SPA JavaScript nor passed to the backends.

```dotenv
OIDC_ENDPOINT_ORIGINS="https://login.example.com https://keys.example.com"
```

Rebuild the SPA and recreate the API after a provider change. CSP constrains browser connections. It does not constrain top-level redirects or server egress. This model relies on the issuer and its authenticated discovery document. HTTPS redirects within native backend transports can reach other HTTPS origins. Keep token and UserInfo endpoints configured to answer directly, and approve only trusted origins in the browser CSP. Angular blocks redirects for its credential-bearing OIDC POSTs. Vue/React retain the SDK's Fetch behavior under CSP, and native JOSE refuses remote JWKS redirects. In production, deploy network egress restrictions, explicit endpoint configuration or per-hop redirect controls if the environment must defend against a compromised issuer or redirected public metadata requests.

If the provider publishes a stable, deployment-controlled HTTPS key URL, Spring Boot also supports `spring.security.oauth2.resourceserver.jwt.jwk-set-uri` alongside `issuer-uri` and `audiences`. To make that source adaptation here, bind the key URI in [application.yml](../backends/spring-boot/src/main/resources/application.yml), read it via `jwt.getJwkSetUri()` in `JwtConfiguration.decoder`, and validate it with the existing HTTPS check before passing it to `NimbusJwtDecoder.withJwkSetUri`. Remove the discovery fetch and keep the decoder's issuer, audience, algorithm, lifetime and application validators. Nimbus still refreshes keys at the configured URI. Verify TLS and downgrade behavior with the test fixture, and update the configured URL if the provider changes it. [Spring Security resource server configuration](https://docs.spring.io/spring-security/reference/7.2/servlet/oauth2/resource-server/jwt.html#oauth2resourceserver-jwt-jwkseturi)

**Verify.** Test an HTTPS split host with a valid issuer, a discovery issuer mismatch, and a plaintext JWKS URL or redirect. Remove a split browser origin from the CSP and confirm connections to that host fail. Confirm a token-supplied key URL cannot determine where the API obtains keys.

Change RS256 only for a documented, supported asymmetric signing algorithm. Edit `spring.security.oauth2.resourceserver.jwt.jws-algorithms` in Spring, `ValidAlgorithms` in .NET, the header check in [Angular's protocol extension](../frontends/angular/src/app/core/auth/oidc.ts), and the `jwtVerify` algorithms in [Vue](../frontends/vue/src/auth/oidc.ts) and [React](../frontends/react/src/auth/oidc.ts). Adjust the ID and access token lists independently when the provider uses different signing policies. Verify acceptance of the new approved signature and rejection of an unapproved algorithm, including unsigned JWTs.

Standard logout uses Angular's [getEndSessionUrl/logoffLocal](../frontends/angular/src/app/core/auth/auth.service.ts) and `signoutRedirect` after local `removeUser()` in Vue and React. If an endpoint is unavailable, local session removal can still succeed. Check the browser actually reaches the trusted endpoint and the next fresh authorization request behaves as expected. An upstream federated session may survive. The reference reads UserInfo from discovery. If a provider supplies the needed profile only in the ID token, use `autoUserInfo: false` in the Angular configuration and `loadUserInfo: false` in Vue and React. Keep new ID-token validation and verify the displayed subject and profile on a fresh session. Cognito needs the localized URL change below.

## 6. Rebuild and verify

Use `docker compose up --build --force-recreate` at the root with the new `.env`. Open the configured public URL, normally `http://localhost:3000`. Sign in from a direct protected URL, check the return route and profile, reload, run the Playground with and without the bearer, and sign out. A build is necessary because the SPA embeds the public settings. If you already switched without signing out, clear the old application's site session in the browser.

| Caller | Public | Protected | Customer | Administration |
|---|---:|---:|---:|---:|
| Anonymous | 200 | 401 | 401 | 401 |
| Authenticated, no permissions | 200 | 200 | 403 | 403 |
| Customer only | 200 | 200 | 200 | 403 |
| Administration only | 200 | 200 | 403 | 200 |
| Both permissions | 200 | 200 | 200 | 200 |

Both APIs authenticate a supplied bearer on public routes. An invalid bearer yields 401 in Spring Security. ASP.NET Core can still serve the route anonymously. See the [REST API reference](rest-api.md).

Also test the corresponding direct routes and navigation links. Give the API an ID token, a mixed SPA/API audience, wrong issuer, wrong resource, missing/expired expiry, invalid signature, unsigned token and an unapproved algorithm in a controlled fixture. Expect 401 on protected endpoints. Confirm malformed and unknown grants cannot pass a permission policy. See [verification commands](testing.md).

| Symptom | Check |
|---|---|
| Sign-in fails before redirect | Exact issuer and discovery, authorization endpoint origin, client registration |
| Blocked browser request | Provider CORS for the SPA and Nginx CSP for the exact HTTPS identity origins |
| Callback mismatch or exchange fails | Registered callback including scheme/port, PKCE S256, state, public-client token exchange and one resource request mechanism |
| Protected API returns 401 | Bearer present, actual access token, dedicated audience, issuer, signature, type and time |
| API returns 403 | Exact claim spelling, all-string array, exact permission values and current assignment |
| Logout appears ineffective | Local session cleared, discovered end-session endpoint and redirect registration, upstream federation |

To add a permission-protected feature, follow the explicit customer and admin guards in [Angular app.routes](../frontends/angular/src/app/app.routes.ts), the `requiresAuth` and `permission` metadata in [Vue Router](../frontends/vue/src/router.ts), or the `RequireAccess` prop in [React App](../frontends/react/src/App.tsx). Add the API operation to its registry and call it from the feature. Keep route and navigation policy separate from HTTP operations. Add a controller method and its `hasAuthority` rule in Spring or a named `RequireClaim` policy and `[Authorize(Policy = "...")]` in .NET.

## Provider recipes

These source alternatives are documented against the linked APIs. They have not been executed against live providers. The local fixtures test the shipped reference policy and the documented Authentik method replacements in isolation. Apply only the amendments warranted by the selected token contract.

### Auth0

| Unchanged | .env | SPA source | API source | Prerequisites |
|---|---|---|---|---|
| Entire baseline for native API permissions | Tenant issuer, public client, API Identifier | Keep `audience` | Keep dedicated resource validation | Enable RBAC and include permissions in the API token |

`customParamsAuthRequest: { audience: config.audience }` and `extraQueryParams: { audience: config.audience }` are already the required settings. If adapting from an RFC 8707 deployment, replace `{ resource: ... }` or `resource: ...` with those existing properties. `{"permissions":["read:customer"]}` works unchanged. Use the namespaced example in step 3 if the tenant sends a literal URL claim instead. Default Auth0 JWT and RFC 9068 dialects can satisfy this policy when the audience is dedicated and ID tokens cannot use it. Check RS256 and the registered RP return URL, then verify the full matrix and actual logout. [Auth0 RBAC](https://auth0.com/docs/get-started/apis/enable-role-based-access-control-for-apis) · [Auth0 RP logout](https://auth0.com/docs/authenticate/login/logout/log-users-out-of-auth0)

### Authentik

| Unchanged | .env | SPA source | Backend source |
|---|---|---|---|
| PKCE, JWT validation, and strict permissions array | Dedicated per-provider issuer, public client ID as the audience, scopes `openid profile email oidc_demo` | Keep the existing `audience` parameter and permission reader for this setup | Replace the single token-purpose method in the chosen backend |

In the setup observed on Authentik 2025.10.2, the JWT access-token serializer adds `azp`, `uid`, and `scope` to a token whose audience is the provider's client ID. Both token kinds may contain nonce and mapped permissions. Use the [connection guide](testing-auth0-and-authentik.md#authentik-2025102-with-a-dedicated-shared-audience-contract) to configure the provider, substitute the exact backend method, and test ID-token rejection. The method requires a singleton client audience, exact string `azp`, and nonblank string `uid` and `scope`. Apply it only to the dedicated application/API with controlled grants and mappings that reserve the complete discriminator for access tokens. Verify that resource binding and token purpose hold on the actual tenant and after upgrades. [Authentik 2025.10.2 token serializer](https://github.com/goauthentik/authentik/blob/version/2025.10.2/authentik/providers/oauth2/id_token.py) · [RFC 8725 §3.12](https://www.rfc-editor.org/rfc/rfc8725.html#section-3.12)

### Amazon Cognito

| Unchanged | .env | SPA source | API source | Prerequisites |
|---|---|---|---|---|
| Read policies and signature/issuer/lifetime checks | User-pool issuer, public client, resource URI, allowed scopes | `resource`, exact hosted origin, hosted logout | Require `token_use=access` and expected `client_id` in addition to the resource | Managed login with resource-bound access tokens |

Use `OIDC_ISSUER=https://cognito-idp.us-east-1.amazonaws.com/us-east-1_EXAMPLE` and `OIDC_AUDIENCE=https://api.example.com`. Request the required public API scopes by their full identifiers. Apply steps 2 and 5 for the documented hosted domain. `{"token_use":"access","client_id":"example-spa","aud":"https://api.example.com","cognito:groups":["demo-customers"]}` illustrates the distinction between client and resource. Keep `permissions` if the provider-side trigger emits it. Otherwise replace `groups` with `cognito:groups` in step 3, including the corresponding Java and C# claim lookup.

Replace the return expression in the Spring `accessTokenValidator` method with the following. It retains the SPA audience exclusion and requires the provider's access purpose and client identity while native validation still checks the API audience.

```java
return new DelegatingOAuth2TokenValidator<>(
    new JwtClaimValidator<List<String>>(
        "aud", audiences -> audiences != null && !audiences.contains(clientId)),
    new JwtClaimValidator<Object>("token_use", "access"::equals),
    new JwtClaimValidator<Object>("client_id", clientId::equals));
```

In .NET replace the return expression in `IsAccessToken`. Check exact JSON types and keep the configured API audience validation in `Program.cs`.

```csharp
return !token.Audiences.Contains(clientId, StringComparer.Ordinal) &&
    claims.TryGetProperty("token_use", out var purpose) &&
    purpose.ValueKind == JsonValueKind.String &&
    purpose.GetString() == "access" &&
    claims.TryGetProperty("client_id", out var client) &&
    client.ValueKind == JsonValueKind.String &&
    client.GetString() == clientId;
```

Use a fixed hosted logout URL in place of the standard end-session lookup. In Angular set `destination = url.href` inside the existing `try` and keep its `finally` cleanup. In Vue/React replace the discovery/signout block after `await manager.removeUser()` with the same URL construction and `location.assign(url.href)`. Use `this.config` for the client ID and logout URL in the Angular service.

```ts
const url = trustedEndpoint("https://demo.auth.us-east-1.amazoncognito.com/logout");
url.searchParams.set("client_id", config.clientId);
url.searchParams.set("logout_uri", config.logoutUrl);
```

Verify an absent/wrong resource, wrong client and wrong `token_use` each return 401, a correctly bound token without grants returns 403, and hosted logout returns to the registered page. [Resource binding](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-define-resource-servers.html#cognito-user-pools-resource-binding) · [Access token](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-the-access-token.html) · [Logout](https://docs.aws.amazon.com/cognito/latest/developerguide/logout-endpoint.html)

### Keycloak

| Unchanged | .env | SPA source | API source | Prerequisites |
|---|---|---|---|---|
| Permission policies | Realm issuer, public SPA, API mapper audience | Remove Auth0 request parameter with default client scope, or request optional mapper scope | Prefer flat permissions, otherwise map only API client roles | API audience mapper only on access tokens |

Use the [provider-side mapper](configuring-provider-permissions.md#keycloak) for a flat array. For `{"resource_access":{"demo-api":{"roles":["demo-customers"]}}}`, use step 3's same mapping but get the array from the intended API client only. In TS use an object guard `asClaims` already present in each token file:

```ts
const claims = decodeSelected(bearer(user));
const groups = claimStrings(asClaims(asClaims(claims.resource_access)["demo-api"]).roles);
```

In Spring import `java.util.Map` and replace the initial groups lookup with the following. Keep the two exact mappings and the array gate.

```java
Object roles = jwt.getClaims().get("resource_access") instanceof Map<?, ?> clients
        && clients.get("demo-api") instanceof Map<?, ?> api ? api.get("roles") : null;
if (!(roles instanceof Collection<?> groups)
    || !groups.stream().allMatch(String.class::isInstance)) return granted;
```

In .NET replace the initial lookup in the step 3 transformation. Keep its cleanup and permission additions. The value of `groups` in the conditional body is the API-specific role array.

```csharp
if (payload.RootElement.TryGetProperty("resource_access", out var clients) &&
    clients.ValueKind == JsonValueKind.Object &&
    clients.TryGetProperty("demo-api", out var api) &&
    api.ValueKind == JsonValueKind.Object &&
    api.TryGetProperty("roles", out var groups) &&
    groups.ValueKind == JsonValueKind.Array &&
    groups.EnumerateArray().All(item => item.ValueKind == JsonValueKind.String))
{
    var names = groups.EnumerateArray().Select(item => item.GetString()).ToHashSet(StringComparer.Ordinal);
    if (names.Contains("demo-customers")) identity.AddClaim(new Claim("permissions", "read:customer"));
    if (names.Contains("demo-administrators")) identity.AddClaim(new Claim("permissions", "read:admin-messages"));
}
```
Keep the token validator when the issuer contract and supported header types match. A payload bearer marker does not replace the signed resource audience. Test a role under another client and a realm administrator role independently. [Keycloak token and audience mappers](https://www.keycloak.org/docs/latest/server_admin/)

### Microsoft Entra ID

| Unchanged | .env | SPA source | API source | Prerequisites |
|---|---|---|---|---|
| Public client flow and endpoint policies | Tenant-specific v2 issuer, distinct API app ID as aud, scope `api://API-ID/demo.access` | Remove Auth0 request property | Rename flat `roles` when values match and require the approved delegated scope | Dedicated API registration issuing v2 delegated tokens |

A delegated token may have `{"scp":"demo.access","roles":["read:customer"]}`. App role values are user entitlements in this configuration. Require the exact delegated scope in addition to native checks so app-only tokens fail. In Spring compose the shipped `accessTokenValidator` predicate with `new JwtClaimValidator<Object>("scp", value -> value instanceof String scope && List.of(scope.split(" ")).contains("demo.access"))` using a `DelegatingOAuth2TokenValidator<>`. In .NET append `&& claims.TryGetProperty("scp", out var scope) && scope.ValueKind == JsonValueKind.String && scope.GetString()!.Split(' ').Contains("demo.access", StringComparer.Ordinal)` to `IsAccessToken`'s return expression. Keep the tenant issuer and API app registration independent of the SPA and reject tokens for Microsoft Graph. If discovery legitimately has split origins, apply step 5. Test app-only JWT and ID-token rejection as well as missing scope. [Entra token claims](https://learn.microsoft.com/en-us/entra/identity-platform/access-token-claims-reference) · [Delegated and application permissions](https://learn.microsoft.com/en-us/troubleshoot/entra/entra-id/app-integration/application-delegated-permission-access-tokens-identity-platform)

### Okta

| Unchanged | .env | SPA source | API source | Prerequisites |
|---|---|---|---|---|
| JWT and API policy when the contract matches | Custom server issuer, API audience and approved scopes | Remove Auth0 parameter if resource is fixed by server; request any conditional claim scope | Use flat permissions or the scoped groups example | Custom authorization server for your API |

Use `https://identity.example.com/oauth2/demo` rather than the org issuer for a custom API. A token with `{"groups":["demo-administrators"]}` requires step 3's explicit mapping on both tiers. With issuer-emitted `permissions`, keep the original converter. Check native token type and real audience and verify both a token for an Okta API and an ID token receive 401. [Okta authorization servers](https://developer.okta.com/docs/concepts/auth-servers/) · [Access token validation](https://developer.okta.com/docs/guides/validate-access-tokens/main/)

### Zitadel

| Unchanged | .env | SPA source | API source | Prerequisites |
|---|---|---|---|---|
| OIDC and action-specific permissions | Set project resource audience, request project audience and role scopes | Remove Auth0 audience parameter | Prefer a flat mapped claim; otherwise restrict nested roles by project and organization | JWT access tokens and dedicated project resource guarantees |

A request can include `urn:zitadel:iam:org:project:id:123:aud` and `urn:zitadel:iam:org:projects:roles`. For a claim such as `{"urn:zitadel:iam:org:project:123:roles":{"demo-customers":{"456":"org.example"}}}`, check the literal claim, role key, and intended organization ID. Use these predicates at the same application mapping points as step 3. Replace the two role-membership decisions with the corresponding predicate calls. Continue to remove direct permission claims before issuing mapped claims in .NET.

```ts
const claims = decodeSelected(bearer(user));
const project = asClaims(claims["urn:zitadel:iam:org:project:123:roles"]);
const hasGrant = (role: string) =>
  typeof asClaims(project[role])["456"] === "string";
return (permission === "read:customer" && hasGrant("demo-customers"))
    || (permission === "read:admin-messages" && hasGrant("demo-administrators"));
```

In the Spring authority converter from step 3, import `java.util.Map` and `java.util.function.Predicate`.

```java
Object project = jwt.getClaims().get("urn:zitadel:iam:org:project:123:roles");
Predicate<String> hasGrant = role -> project instanceof Map<?, ?> roles
    && roles.get(role) instanceof Map<?, ?> organizations
    && organizations.get("456") instanceof String;
if (hasGrant.test("demo-customers")) granted.add(new SimpleGrantedAuthority("read:customer"));
if (hasGrant.test("demo-administrators")) granted.add(new SimpleGrantedAuthority("read:admin-messages"));
```

```csharp
bool HasGrant(string role) =>
    payload.RootElement.TryGetProperty("urn:zitadel:iam:org:project:123:roles", out var project) &&
    project.ValueKind == JsonValueKind.Object &&
    project.TryGetProperty(role, out var organizations) &&
    organizations.ValueKind == JsonValueKind.Object &&
    organizations.TryGetProperty("456", out var domain) && domain.ValueKind == JsonValueKind.String;
if (HasGrant("demo-customers")) identity.AddClaim(new Claim("permissions", "read:customer"));
if (HasGrant("demo-administrators")) identity.AddClaim(new Claim("permissions", "read:admin-messages"));
```
Keep strict type checking in the application-side map. If ID tokens also contain the requested project audience and can satisfy the API checks, obtain a documented mutually exclusive access-token policy or stop. Test cross-organization roles and all audiences from both actual tokens. [Zitadel roles and project audience](https://zitadel.com/docs/guides/integrate/retrieve-user-roles)

### Duende IdentityServer

| Unchanged | .env | SPA source | API source | Prerequisites |
|---|---|---|---|---|
| Entire build when the deployed contract already matches | Server issuer, resource, public client, API scope | When using standard resource indicators apply step 2 | Same permission and JWT policy unless issuance differs | JWT access token, dedicated API resource and appropriate license |

If the server accepts the existing `audience` request and emits the same access-token claims, no source changes are needed. For a conventional resource-indicator configuration change Angular to `customParamsAuthRequest: { resource: config.audience }` and Vue/React to `resource: config.audience`, and include the API scope in `OIDC_SCOPES`. A single permission must still serialize as `{"permissions":["read:customer"]}`, not as a scalar. Test the one-permission case and an ID token issued to the SPA. [Duende resource indicators](https://docs.duendesoftware.com/identityserver/fundamentals/resources/isolation/) · [Duende claims](https://docs.duendesoftware.com/identityserver/fundamentals/claims/)
