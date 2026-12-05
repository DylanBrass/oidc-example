# Connect Auth0 or Authentik and test the demo

Use a test application and test accounts. Never paste credentials or raw tokens into a ticket, repository, or online decoder. The examples use fictional domains and client IDs. The repository owner previously confirmed Auth0 login and API behavior across the three SPAs. For Authentik 2025.10.2, the owner observed login, decoded claims, permission extraction, and admin-only navigation. Live Authentik API success and ID-token rejection were not confirmed. This pass uses local signed fixtures and does not establish live ASP.NET Core compatibility with either provider.

## Auth0 with the shipped policy

1. Create a **Single Page Application** under **Applications**. Configure **Allowed Callback URLs** as `http://localhost:3000/callback`, **Allowed Logout URLs** as `http://localhost:3000/`, and **Allowed Web Origins** as `http://localhost:3000`. Enable Authorization Code with PKCE and use the public client ID. Register your exact HTTPS URLs for a deployed SPA. [Auth0 SPA settings](https://auth0.com/docs/get-started/applications/application-settings)
2. Create a custom API with an identifier such as `https://demo-api.example.invalid` and RS256 signing. Under the API's **Permissions** tab, add `read:customer` and `read:admin-messages`. In **Settings**, enable **RBAC** and **Add Permissions in the Access Token**. The API identifier must be a dedicated resource audience that the issuer reserves for API access tokens. [Auth0 RBAC](https://auth0.com/docs/manage-users/access-control/configure-core-rbac/enable-role-based-access-control-for-apis)
3. Use the API's user-delegated application access policy with a required client grant. Authorize the SPA for this API as **User Access**, with both application permissions. The corresponding client grant has `subject_type: user`, the SPA client ID, the API identifier as its audience, and both permissions in its scope list. This is the SPA's ceiling. Assign each user's entitlements separately. Dashboard labels may vary by tenant. [Auth0 client grants](https://auth0.com/docs/get-started/applications/application-access-to-apis-client-grants)
4. Create the Customer and Administrator roles under **User Management → Roles** and assign the corresponding single permission to each. Prepare ordinary, Customer-only, Administrator-only, and both-permissions test users. After changing assignments, sign out and sign in again to obtain fresh tokens. [Provider permission setup](configuring-provider-permissions.md#auth0)

### Optional first-login Customer Action

Keep automatic role assignment in the Auth0 tenant. In a test tenant, create a dedicated Management API client with only `update:users`, which the user-role assignment endpoint requires. This permission is tenant-wide. In an Auth0 **Post Login Action**, add the `auth0` v5 dependency and put the Management API credentials and the example allowlist values in Action secrets. Keep the Action disabled for your ordinary-user test or use a separate test connection. No Action credential belongs in this repository. [Management API in Auth0 Actions](https://support.auth0.com/center/s/article/using-the-management-api-in-actions)

```js
const { ManagementClient } = require("auth0");

exports.onExecutePostLogin = async (event) => {
  const secrets = event.secrets;
  if (
    event.client.client_id !== secrets.DEMO_SPA_CLIENT_ID ||
    event.connection.name !== secrets.DEMO_CONNECTION ||
    event.stats.logins_count !== 1
  ) {
    return;
  }

  const management = new ManagementClient({
    domain: secrets.MANAGEMENT_DOMAIN,
    clientId: secrets.MANAGEMENT_CLIENT_ID,
    clientSecret: secrets.MANAGEMENT_CLIENT_SECRET,
  });
  await management.users.roles.assign(event.user.user_id, {
    roles: [secrets.CUSTOMER_ROLE_ID],
  });
};
```

Set `CUSTOMER_ROLE_ID` to the fixed Customer role ID. The Action does not derive a role from user input. Reauthenticate if the first token predates the assignment. The Action is an optional provider-side example and was not exercised by the local fixtures.

Run `cp .env.example .env` at the repository root and edit `.env`:

```dotenv
FRONTEND=angular
BACKEND=spring-boot
APP_PUBLIC_URL=http://localhost:3000
OIDC_ISSUER=https://demo-tenant.example.invalid/
OIDC_CLIENT_ID=auth0-public-spa-example
OIDC_AUDIENCE=https://demo-api.example.invalid
OIDC_SCOPES="openid profile email"
OIDC_ENDPOINT_ORIGINS=
```

Keep the shipped backend method shown below. Start with `docker compose up --build`.

## Authentik 2025.10.2 with a dedicated shared-audience contract

1. Create a dedicated **OAuth2/OpenID Provider** and link it to a demo application with slug `oidc-demo`. Select the **Public** client type, a strict callback `http://localhost:3000/callback`, an RSA signing key capable of RS256, and **per-provider** issuer mode. Enable Authorization Code with PKCE for this SPA. Leave the logout notification URI empty. The SPA uses the discovered end-session endpoint and performs local cleanup if provider logout is unavailable. [Authentik OAuth2 provider](https://docs.goauthentik.io/add-secure-apps/providers/oauth2/)
2. Create independent `oidc-demo-customers` and `oidc-demo-administrators` groups. Prepare users with neither, each individually, and both. Under **Customization → Property Mappings**, create an OAuth2/OpenID scope mapping with scope name `oidc_demo`:

   ```python
   permissions = []
   if ak_is_group_member(request.user, name="oidc-demo-customers"):
       permissions.append("read:customer")
   if ak_is_group_member(request.user, name="oidc-demo-administrators"):
       permissions.append("read:admin-messages")
   return {"permissions": permissions}
   ```

3. Attach the `openid`, `profile`, `email`, and `oidc_demo` scope mappings to that provider. Enable **Include claims in ID token** so mapped claims are included in emitted JWTs for this setup. Permissions may appear in both kinds of token. Never use them to identify access tokens. Use `oidc_demo` as a requested mapping scope only. Its name is arbitrary and the API validates no particular scope value. [Scope mappings](https://docs.goauthentik.io/add-secure-apps/providers/property-mappings/) · [Expression helpers](https://docs.goauthentik.io/add-secure-apps/providers/property-mappings/expression/)

```dotenv
FRONTEND=angular
BACKEND=spring-boot
APP_PUBLIC_URL=http://localhost:3000
OIDC_ISSUER=https://login.example.invalid/application/o/oidc-demo/
OIDC_CLIENT_ID=authentik-public-spa-example
OIDC_AUDIENCE=authentik-public-spa-example
OIDC_SCOPES="openid profile email oidc_demo"
OIDC_ENDPOINT_ORIGINS=
```

The issuer must exactly match discovery, including the trailing slash. The application accepts the equal audience and client ID at configuration time. With the shipped access-token policy, protected requests receive 401 even if login works and the menu shows granted permissions. Replace only the method in your chosen backend as shown below, then run `docker compose up --build --force-recreate`. Keep the existing audience authorization parameter and the existing issuer, audience, lifetime, signature, and permission validation.

This adaptation relies on a dedicated per-provider issuer and one application/API trust boundary. In the observed setup, ID and access tokens have the client audience. The tagged serializer adds `azp`, `uid`, and `scope` for access tokens. The examples require all three with the correct types and values and a singleton audience equal to the client ID. Nonce can appear in either kind of token. Reserve the complete discriminator for access-token issuance. Restrict provider policies, grant types, and claim mappings, and prevent mappings from overriding registered trust claims or adding the full discriminator to ID tokens. Verify these guarantees against actual tokens after setup and after each provider upgrade. Use this adaptation only when those guarantees hold. [Authentik 2025.10.2 token serializer](https://github.com/goauthentik/authentik/blob/version/2025.10.2/authentik/providers/oauth2/id_token.py) · [RFC 8725 §3.12](https://www.rfc-editor.org/rfc/rfc8725.html#section-3.12)

### Spring Boot method

Edit [JwtConfiguration.java](../backends/spring-boot/src/main/java/example/oidc/configuration/JwtConfiguration.java). All referenced types are already imported. The shipped method:

```java
private static OAuth2TokenValidator<Jwt> accessTokenValidator(String clientId) {
  return new JwtClaimValidator<List<String>>(
      "aud", audiences -> audiences != null && !audiences.contains(clientId));
}
```

Replace it with:

<!-- authentik-spring-method -->
```java
private static OAuth2TokenValidator<Jwt> accessTokenValidator(String clientId) {
  return new DelegatingOAuth2TokenValidator<>(
      new JwtClaimValidator<List<String>>("aud", List.of(clientId)::equals),
      new JwtClaimValidator<Object>("azp", clientId::equals),
      new JwtClaimValidator<Object>(
          "uid", value -> value instanceof String uid && !uid.isBlank()),
      new JwtClaimValidator<Object>(
          "scope", value -> value instanceof String scope && !scope.isBlank()));
}
```

### ASP.NET Core method

Edit [JwtPolicy.cs](../backends/aspnet-core/src/Configuration/JwtPolicy.cs). The existing JSON types and LINQ support are sufficient. The shipped method:

```csharp
private static bool IsAccessToken(JsonWebToken token, JsonElement claims, string clientId)
{
    return !token.Audiences.Contains(clientId, StringComparer.Ordinal);
}
```

Replace it with:

<!-- authentik-dotnet-method -->
```csharp
private static bool IsAccessToken(JsonWebToken token, JsonElement claims, string clientId)
{
    return token.Audiences.SequenceEqual(new[] { clientId }, StringComparer.Ordinal) &&
        claims.TryGetProperty("azp", out var azp) &&
        azp.ValueKind == JsonValueKind.String &&
        string.Equals(azp.GetString(), clientId, StringComparison.Ordinal) &&
        HasNonBlankString("uid") &&
        HasNonBlankString("scope");

    bool HasNonBlankString(string name) =>
        claims.TryGetProperty(name, out var value) &&
        value.ValueKind == JsonValueKind.String &&
        !string.IsNullOrWhiteSpace(value.GetString());
}
```

When switching back to Auth0, sign out, restore the method labeled **shipped** in the backend you changed, put the Auth0 values back in `.env`, and rebuild both containers. No runtime provider switch is used.

## Verify login, permissions, and API responses

Set `FRONTEND` and `BACKEND` in the same `.env`. Rebuild each time you change the pair. Adapt the selected backend before testing its Authentik pairing.

| FRONTEND | BACKEND |
|---|---|
| `angular` | `spring-boot` |
| `angular` | `aspnet-core` |
| `vue` | `spring-boot` |
| `vue` | `aspnet-core` |
| `react` | `spring-boot` |
| `react` | `aspnet-core` |

1. Open `http://localhost:3000`. Test direct URLs `/protected`, `/customer`, `/admin`, and `/profile` before sign-in. Test the regular user and each permission combination against the [access matrix](adapting-identity-providers.md#6-rebuild-and-verify).
2. Use Profile to inspect selected ID/access claims locally. Distinguish the dedicated API audience on Auth0 from the fixed shared audience on the dedicated Authentik issuer. Verify exact permission strings and the access-only claim contract. The profile view is a decoded projection.
3. Use the API Playground to call all four message endpoints. Toggle **Send requests without the bearer token** when signed in. Expect 401 after deliberate omission on protected calls and 403 when a valid token lacks the permission. Customer should show two successful calls for an authorized user. The public call omits the bearer.
4. For a local negative check, inspect the browser's token exchange in developer tools. Use only a disposable test account and a local shell. Paste the ID token at a hidden prompt and submit it to the loopback API. The shell history contains the command but no token value. Avoid verbose HTTP output or shell tracing, and close the developer tools afterward.

   ```bash
   read -rs -p "ID token from local test sign-in: " ID_TOKEN
   printf '\n'
   printf 'header = "Authorization: Bearer %s"\n' "$ID_TOKEN" |
     curl --config - --silent --show-error --output /dev/null \
       --write-out '%{http_code}\n' http://localhost:3000/api/messages/protected
   unset ID_TOKEN
   ```

   Expect **401**. Compare with a valid access token for the same account, which should return 200 on this authenticated-only route.

| Symptom | Check |
|---|---|
| Callback or login fails | Exact registered URLs, HTTPS discovery issuer, public client, PKCE, and CSP connection origins |
| Every protected API returns 401 after Authentik login | Selected backend method, fresh image, singleton audience, and access-only claim values and JSON types |
| Auth0 token lacks API audience or is opaque | Audience request, custom API identifier, application access policy, and RS256 |
| A valid access token returns 403 | Effective role/group assignment, access-token permission array, case, and whether the token predates assignment |
| ID token returns 200 on a protected endpoint | Stop using the issuer configuration, inspect the audience and purpose contract, and correct it before deployment |
