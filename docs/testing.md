# Verification

```sh
for app in angular vue react; do
  (cd "frontends/$app" && npm ci && npm run format:check && npm run lint && npm run build && npm test) || exit
done
node --test frontends/build-config.test.mjs
(cd backends/spring-boot && ./gradlew build)
(cd backends/aspnet-core && dotnet restore tests --locked-mode && dotnet test tests --no-restore -c Release)

python3 -m venv /tmp/oidc-reference-test
/tmp/oidc-reference-test/bin/pip install -r tests/integration/requirements.txt
/tmp/oidc-reference-test/bin/python tests/integration/rest_matrix.py
```

The signed REST fixture uses real TLS discovery endpoints and JWT signatures against the compiled backends. It exercises approved and unapproved split JWKS origins, exact discovery issuer, HTTPS requirements, and rejected redirects. Malformed discovery and unavailable keys leave the app healthy and give protected callers 401. JWT header URLs are ignored. It tests ordinary JWTs without RFC 9068 fields, accepted RFC 9068-shaped tokens, missing and expired expiry, wrong issuer/audience/signature, unsigned and unapproved algorithms, ID token substitution, mixed audiences, malformed permission arrays, and independent permission grants.

Install native Nginx and Chromium to run the browser suite against all six compiled pairs. The fixture checks request binding using S256, callback parameters and ID-token rejection, API behavior with or without a bearer, direct route entry, permission navigation, restoration and logout. Browser trust is pinned to the fixture certificate. The issuer and protocol endpoints run on separate approved HTTPS origins. A third TLS origin checks that the browser does not forward a token-exchange POST after an unapproved redirect.

```sh
(cd tests/integration/browser && npm ci && npx playwright install --with-deps chromium)
/tmp/oidc-reference-test/bin/python tests/integration/browser_matrix.py
```

Use `NGINX_BIN` and `NGINX_MIME_TYPES` if Nginx is installed outside the standard paths. To verify Compose configuration only, append `--config-only` to each invocation below. Full mode builds and runs the two containers and checks the SPA and REST proxy.

```sh
for frontend in angular vue react; do
  for backend in spring-boot aspnet-core; do
    tests/integration/compose-smoke.sh "$frontend" "$backend" || exit
  done
done
```

Live verification is separate. Set up a real tenant using the [provider permission guide](configuring-provider-permissions.md#auth0), check actual token issuance and work through the [shared access matrix](adapting-identity-providers.md#6-rebuild-and-verify). For a provider adaptation also test its origin, purpose and audience guarantees, and logout behavior for that provider.
