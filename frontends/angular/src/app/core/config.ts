import { InjectionToken } from "@angular/core";
import { environment } from "../../environments/environment";

export interface PublicConfig {
  issuer: string;
  endpointOrigins?: readonly string[];
  clientId: string;
  audience: string;
  scopes: string;
  publicUrl: string;
  callbackUrl: string;
  logoutUrl: string;
}

export function requireAppOrigin(publicUrl: string, origin: string): void {
  if (publicUrl !== origin) {
    throw new Error(
      "The browser origin must match the configured APP_PUBLIC_URL.",
    );
  }
}

export function buildConfig(): PublicConfig {
  const publicUrl = environment.APP_PUBLIC_URL;
  requireAppOrigin(publicUrl, location.origin);
  return {
    // Set the public client and dedicated API resource in .env. See docs/adapting-identity-providers.md.
    issuer: environment.OIDC_ISSUER,
    endpointOrigins:
      environment.OIDC_ENDPOINT_ORIGINS.split(/\s+/).filter(Boolean),
    clientId: environment.OIDC_CLIENT_ID,
    audience: environment.OIDC_AUDIENCE,
    scopes: environment.OIDC_SCOPES,
    publicUrl,
    callbackUrl: publicUrl + "/callback",
    logoutUrl: publicUrl + "/",
  };
}

export const PUBLIC_CONFIG = new InjectionToken<PublicConfig>(
  "Public build configuration",
);
