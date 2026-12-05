# Architecture

Each deployment selects one SPA, one REST resource server and one trusted identity provider. The SPA and API share a browser origin through Nginx. The frontend images follow Champlain PetClinic’s Node build and Nginx runtime pattern. The backend follows the same [REST contract](../rest-api.md) for each provider and framework. [PetClinic frontend Dockerfile](https://github.com/cgerard321/champlain_petclinic/blob/main/petclinic-frontend/Dockerfile) · [Employee frontend Dockerfile](https://github.com/cgerard321/champlain_petclinic/blob/main/employee-frontend/Dockerfile) · [Dev-tools frontend Dockerfile](https://github.com/cgerard321/champlain_petclinic/blob/main/dev-tools-frontend/Dockerfile)

## Decisions

1. **Hosted Authorization Code with PKCE.** The Angular OIDC SDK handles Angular callbacks, discovery and native token validation. Vue uses the OIDC `UserManager` with reactive composables, and React integrates the manager through `react-oidc-context`. The Angular SDK verifies new ID tokens, and Vue and React use JOSE to verify them before storing the session. Discovery must identify the configured issuer exactly. Discovered endpoints must use HTTPS. Configure additional browser connection origins with `OIDC_ENDPOINT_ORIGINS` when the issuer uses separate hosts. A page refresh restores the saved session while its access token remains current. Access-token expiry requires sign-in, which can reuse the hosted SSO session.
2. **Resource-server validation and permissions.** Spring Security and ASP.NET Core JWT Bearer validate a signed RS256 JWT, exact issuer, membership in the configured API audience, required expiry, applicable not-before time and user subject. Both add the mandatory backend-only `OIDC_ACCESS_TOKEN_CHECK` to enforce the configured positive purpose contract. Equal client and audience values are allowed. The issuer must guarantee that ID tokens cannot meet the policy for this resource. [Provider connection guide](../testing-auth0-and-authentik.md) The guarded permission converters grant exact values from the top-level string array. RFC 9068 typing is optional. [Token contract](../adapting-identity-providers.md#4-keep-mutually-exclusive-api-token-validation)
3. **Two-layer REST backends.** The Presentation Layer handles HTTP requests and responses. The Business Layer defines demo permissions and builds the Customer message using the authenticated subject. Assign roles directly in the identity provider's administration interface. Users sign in again to receive updated claims.
4. **Build-time SPA settings and same-origin REST.** Compose passes only public settings to the frontend build. Angular compiles an environment file. Vue and React compile Vite environment variables. Nginx serves static assets, applies the build-generated CSP and proxies the same-origin API. Backend settings are read at startup and validated independently. Bearer attachment remains restricted to the trusted API.

Each feature page chooses its own API operations. Route guards and navigation read one reactive session and do not choose requests. The Customer page independently loads a protected message and an anonymous public message. Angular redirects any expired session to Sign In, including from public pages. Vue rechecks the current protected route and React re-renders its protected route element on context changes.

## Backend layers

| Layer | Spring Boot package | ASP.NET Core namespace | Responsibility |
|---|---|---|---|
| Presentation Layer | `example.oidc.presentationlayer` | `OidcDemo.PresentationLayer` | REST controllers, HTTP request and response models, validation and problem responses |
| Business Layer | `example.oidc.businesslayer` | `OidcDemo.BusinessLayer` | Demo permissions and customer message personalization in `MessageService` |

Controllers pass the validated subject to `MessageService`. Security configuration applies the permission policies before the controllers run. Spring Boot keeps configuration in `example.oidc.configuration`. ASP.NET Core keeps security settings in `OidcDemo.Configuration` and registers dependencies in `Program.cs`.

## Browser OIDC library choice

Angular delegates ID-token signatures, issuer, audience, nonce, initial expiry and optional `at_hash` to its SDK. Its HTTP interceptor rejects credential-bearing POST redirects, stops the SDK from retrying a blocked code exchange indefinitely, and checks the token response for the remaining claim requirements. The Vue and React SDK validates the authorization response and compares the caller's nonce, but its token-request transport follows browser redirects within the deployment CSP and its response validator does not authenticate ID-token signatures or validate issuer, audience or expiry. Their manager uses the configured issuer's signing keys and checks those claims before publishing a new session. OIDC Core permits TLS server validation in place of a signature check for an ID token received directly from the token endpoint. [Frontend comparison](../frontend-comparison/README.md#authentication-libraries) · [OpenID Connect Core §3.1.3.7](https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation)

Each SDK restores the session it previously accepted. A page reload may occur while the provider is unavailable or after its signing keys rotate. Rechecking the saved ID token adds a network dependency and leaves same-origin scripts with the same access to session state. A renewal response may omit the ID token and keep the previously accepted identity. The reference apps use reauthentication when bearer access expires. The backend validates every bearer token independently. [OpenID Connect Core §12.2](https://openid.net/specs/openid-connect-core-1_0.html#RefreshTokenResponse)

The ID and access token settings independently pin RS256. Discovery and JWKS supply provider metadata and signing keys from the configured issuer’s trusted HTTPS discovery metadata. [Endpoint and algorithm changes](../adapting-identity-providers.md#5-adapt-trusted-endpoints-algorithms-and-logout)

The SDKs keep tokens in browser session storage to support page reloads. JavaScript running on the SPA origin can read those tokens and make API requests as the signed-in user. The proxy serves a Content Security Policy, and the apps restrict where they send bearer tokens. Keep scripts and dependencies on this origin trusted, keep access-token lifetimes short, and assess the risk of browser-held tokens before reusing this architecture for sensitive applications. [OAuth 2.0 for Browser-Based Applications](https://www.rfc-editor.org/rfc/rfc10017.html#section-5)

## UML

[System components](uml/system.puml) · [Deployment](uml/deployment.puml) · [Configuration](uml/configuration.puml) · [Backend layers](uml/layers.puml) · [PKCE sign-in](uml/pkce.puml) · [Authenticated REST request](uml/api-request.puml) · [Permission enforcement](uml/permissions.puml)

[Rendered system diagram](uml/system.svg) · [Rendered deployment](uml/deployment.svg) · [Rendered configuration](uml/configuration.svg) · [Rendered layers](uml/layers.svg) · [Rendered PKCE flow](uml/pkce.svg) · [Rendered REST request](uml/api-request.svg) · [Rendered authorization](uml/permissions.svg)
