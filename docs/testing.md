# Verification

```sh
for app in angular vue react; do
  (cd "frontends/$app" && npm ci && npm run format:check && npm run lint && npm run typecheck && npm run build && npm test) || exit
done
node --test frontends/build-config.test.mjs
(cd backends/spring-boot && ./gradlew build)
(cd backends/aspnet-core && dotnet restore tests --locked-mode && dotnet test tests --no-restore -c Release)

python3 -m venv /tmp/oidc-reference-test
/tmp/oidc-reference-test/bin/pip install -r tests/integration/requirements.txt
/tmp/oidc-reference-test/bin/python tests/integration/rest_matrix.py
```

The signed REST fixture uses real TLS discovery endpoints and JWT signatures against the compiled backends. It exercises split HTTPS JWKS origins without backend allowlisting, exact discovery issuer, valid HTTPS redirects, and issuer binding after a metadata redirect. An HTTP listener confirms that plaintext JWKS URLs and HTTPS-to-HTTP redirects for discovery or JWKS receive no request. Malformed discovery and unavailable keys leave anonymous health checks available and give protected callers 401. JWT header URLs are ignored. It tests ordinary JWTs without RFC 9068 fields, accepted RFC 9068-shaped tokens, missing and expired expiry, wrong issuer/audience/signature, unsigned and unapproved algorithms, ID token substitution, mixed audiences, malformed permission arrays, and independent permission grants.

Public GET and HEAD requests are exercised with no bearer, a valid bearer, and an invalid bearer. The invalid bearer produces 401 in Spring Security and permits anonymous access in ASP.NET Core. See the [REST contract](rest-api.md).

Install native Nginx and Chromium to run the browser suite against all six compiled pairs. The fixture checks request binding using S256, callback parameters and ID-token rejection, API behavior with or without a bearer, direct route entry, permission navigation, restoration and logout. Browser trust is pinned to the fixture certificate. The issuer and protocol endpoints run on separate HTTPS origins listed in the browser CSP. A third TLS origin checks that the browser does not forward a token-exchange POST after an unapproved redirect.

```sh
(cd tests/integration/browser && npm ci && npx playwright install --with-deps chromium)
/tmp/oidc-reference-test/bin/python tests/integration/browser_matrix.py
```

The browser suite also verifies the bearer and HTTP response for both Customer requests, and checks an open page at access-token expiry. Angular redirects even from a public page. Vue and React keep the public page available.

To test the Authentik contract, use a disposable copy of the repository. Apply exactly the replacements in the [connection guide](testing-auth0-and-authentik.md#authentik-2025102-with-a-dedicated-shared-audience-contract) to both backends, then rebuild them. Run the same suites using the test-only fixture selector:

```sh
/tmp/oidc-reference-test/bin/python tests/integration/rest_matrix.py --authentik
/tmp/oidc-reference-test/bin/python tests/integration/browser_matrix.py --authentik
```

The signed fixture tests arbitrary nonblank scopes, exact client identity, singleton audience, strict JSON claim types and ID-token substitution. The unmodified build must start with an equal audience and client ID and still return 401 for a shared-audience protected request. Run the default suite from the unmodified project.

Use `NGINX_BIN` and `NGINX_MIME_TYPES` if Nginx is installed outside the standard paths. To verify Compose configuration only, append `--config-only` to each invocation below. Full mode builds and runs the two containers and checks the SPA and REST proxy.

```sh
for frontend in angular vue react; do
  for backend in spring-boot aspnet-core; do
    tests/integration/compose-smoke.sh "$frontend" "$backend" || exit
  done
done
```

Live verification is separate. Set up a real tenant using the [Auth0 and Authentik connection guide](testing-auth0-and-authentik.md), check actual token issuance and work through the [shared access matrix](adapting-identity-providers.md#6-rebuild-and-verify). For a provider adaptation also test its origin, purpose and audience guarantees, and logout behavior for that provider.
