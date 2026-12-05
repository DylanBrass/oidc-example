import type { PublicConfig } from "../config";

// Align trusted endpoints and Nginx CSP for split origins. See docs/adapting-identity-providers.md.
export function trustedEndpoint(value: string, config: PublicConfig): URL {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hash ||
    (url.origin !== new URL(config.issuer).origin &&
      !config.endpointOrigins?.includes(url.origin))
  ) {
    throw new Error("Untrusted identity provider endpoint.");
  }
  return url;
}
