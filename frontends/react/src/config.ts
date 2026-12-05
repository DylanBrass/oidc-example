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
  const publicUrl = import.meta.env.VITE_APP_PUBLIC_URL;
  requireAppOrigin(publicUrl, location.origin);
  return {
    // Set the public client and dedicated API resource in .env. See docs/adapting-identity-providers.md.
    issuer: import.meta.env.VITE_OIDC_ISSUER,
    endpointOrigins: import.meta.env.VITE_OIDC_ENDPOINT_ORIGINS.split(
      /\s+/,
    ).filter(Boolean),
    clientId: import.meta.env.VITE_OIDC_CLIENT_ID,
    audience: import.meta.env.VITE_OIDC_AUDIENCE,
    scopes: import.meta.env.VITE_OIDC_SCOPES,
    publicUrl,
    callbackUrl: publicUrl + "/callback",
    logoutUrl: publicUrl + "/",
  };
}
