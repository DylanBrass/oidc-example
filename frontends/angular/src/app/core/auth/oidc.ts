import {
  HttpErrorResponse,
  HttpResponse,
  type HttpInterceptorFn,
} from "@angular/common/http";
import { inject } from "@angular/core";
import {
  LogLevel,
  type OidcSecurityService,
  type OpenIdConfiguration,
} from "angular-auth-oidc-client";
import { catchError, firstValueFrom, tap, throwError } from "rxjs";
import { PUBLIC_CONFIG, type PublicConfig } from "../config";
import { decodeSelected } from "./token";
import { trustedEndpoint } from "./endpoint-policy";

export function oidcSettings(config: PublicConfig): OpenIdConfiguration {
  return {
    configId: JSON.stringify([config.issuer, config.clientId]),
    authority: config.issuer,
    authWellknownEndpointUrl:
      config.issuer.replace(/\/$/, "") + "/.well-known/openid-configuration",
    clientId: config.clientId,
    redirectUrl: config.callbackUrl,
    postLogoutRedirectUri: config.logoutUrl,
    responseType: "code",
    scope: config.scopes,
    autoUserInfo: true,
    silentRenew: false,
    triggerRefreshWhenIdTokenExpired: false,
    logLevel: LogLevel.None,
    historyCleanupOff: true,
    triggerAuthorizationResultEvent: true,
    // Auth0 requests its API using audience. See docs/adapting-identity-providers.md for resource and scopes.
    customParamsAuthRequest: { audience: config.audience },
  };
}

export function returnPath(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//")
  )
    return "/";
  const base = "https://local.invalid";
  const url = new URL(value, base);
  return url.origin === base && url.pathname !== "/callback"
    ? url.pathname + url.search + url.hash
    : "/";
}

function validateTokenResponse(
  body: unknown,
  config: PublicConfig,
  grant: string,
) {
  const { clientId } = config;
  const token =
    body && typeof body === "object" && "id_token" in body
      ? body.id_token
      : undefined;
  if (grant === "refresh_token" && token === undefined) return;
  if (typeof token !== "string" || !token) throw new Error("Missing ID token.");

  // The SDK verifies signature, issuer, audience, nonce and initial expiry. Pin the ID token algorithm here.
  // See docs/adapting-identity-providers.md before changing this policy.
  const { alg } = decodeSelected(token, "header");
  const { sub, aud, azp, iat, exp, nbf } = decodeSelected(token);
  const now = Date.now() / 1000;
  if (
    alg !== "RS256" ||
    typeof sub !== "string" ||
    !sub.trim() ||
    typeof iat !== "number" ||
    !Number.isFinite(iat) ||
    typeof exp !== "number" ||
    !Number.isFinite(exp) ||
    (grant === "refresh_token" && exp <= now) ||
    (Array.isArray(aud) && aud.some((audience) => audience !== clientId)) ||
    (azp !== undefined && azp !== clientId) ||
    (nbf !== undefined &&
      (typeof nbf !== "number" || !Number.isFinite(nbf) || nbf > now))
  )
    throw new Error("Unexpected ID token claims.");
}

export async function discover(
  oidc: OidcSecurityService,
  config: PublicConfig,
) {
  const metadata = await firstValueFrom(oidc.preloadAuthWellKnownDocument());
  if (metadata.issuer !== config.issuer)
    throw new Error("Unexpected discovery issuer.");
  for (const endpoint of [
    metadata.authorizationEndpoint,
    metadata.tokenEndpoint,
    metadata.jwksUri,
  ]) {
    if (!endpoint) throw new Error("Missing identity provider endpoint.");
    trustedEndpoint(endpoint);
  }
  for (const endpoint of [
    metadata.userInfoEndpoint,
    metadata.endSessionEndpoint,
  ]) {
    if (endpoint) trustedEndpoint(endpoint);
  }
  return metadata;
}

export const oidcProtocolInterceptor: HttpInterceptorFn = (request, next) => {
  const config = inject(PUBLIC_CONFIG);
  const url = new URL(request.url, config.publicUrl);
  if (url.origin === config.publicUrl) return next(request);
  try {
    trustedEndpoint(request.url);
  } catch (error) {
    return throwError(() => error);
  }
  return next(
    request.clone({
      // A 307/308 can resend the code or verifier. SDK 22 exposes no token-request redirect option.
      ...(request.method === "POST" ? { redirect: "error" } : {}),
      credentials: "omit",
      timeout: 10000,
    }),
  ).pipe(
    // SDK 22 retries status-zero exchange failures without a limit, including blocked redirects.
    catchError((error: unknown) =>
      throwError(() =>
        error instanceof HttpErrorResponse && error.status === 0
          ? new Error("The HTTPS identity request failed.")
          : error,
      ),
    ),
    tap((event) => {
      if (
        request.method !== "POST" ||
        !(event instanceof HttpResponse) ||
        typeof request.body !== "string"
      )
        return;
      const grant = new URLSearchParams(request.body).get("grant_type");
      if (grant === "authorization_code" || grant === "refresh_token") {
        validateTokenResponse(event.body, config, grant);
      }
    }),
  );
};
