import { describe, expect, it } from "vitest";
import { User } from "oidc-client-ts";
import { requireAppOrigin } from "../config";
import { permissions } from "../api/endpoints";
import { bearer, can, profile } from "./token";
import { oidcSettings, returnPath } from "./oidc";

const origin = "http://localhost:3000";
const config = {
  issuer: "https://auth.example.org/",
  clientId: "spa",
  audience: "https://api.example.org",
  scopes: "openid email profile",
  publicUrl: origin,
  callbackUrl: origin + "/callback",
  logoutUrl: origin + "/",
};

function session(claims: Record<string, unknown>, expires = 60) {
  return new User({
    access_token: "header." + btoa(JSON.stringify(claims)) + ".signature",
    token_type: "Bearer",
    profile: {
      sub: "reader",
      iss: config.issuer,
      aud: config.clientId,
      exp: 1,
      iat: 1,
    },
    expires_at: Math.floor(Date.now() / 1000) + expires,
  });
}

describe("provider and session rules", () => {
  it("uses the configured authorization request parameter", () => {
    expect(oidcSettings(config)).toMatchObject({
      extraQueryParams: { audience: config.audience },
      response_type: "code",
    });
  });

  it("restores only internal routes", () => {
    expect(returnPath("/customer?tab=1#details")).toBe(
      "/customer?tab=1#details",
    );
    expect(returnPath("/\\other.example.org")).toBe("/");
    expect(returnPath("//other.example.org")).toBe("/");
    expect(returnPath("/callback")).toBe("/");
  });

  it("grants only exact independent permissions from well-formed arrays", () => {
    const cases = [
      [null, false, false],
      [[], false, false],
      [["read:customer"], true, false],
      [["read:admin-messages"], false, true],
      [["read:customer", "read:admin-messages"], true, true],
      [["read:customer", 7], false, false],
      [["READ:CUSTOMER"], false, false],
      ["read:customer", false, false],
    ] as const;
    expect(can(null, permissions.customer)).toBe(false);
    for (const [claim, customer, admin] of cases) {
      const user = session({ permissions: claim });
      expect(can(user, permissions.customer)).toBe(customer);
      expect(can(user, permissions.admin)).toBe(admin);
    }
    expect(bearer(session({}, -60))).toBeUndefined();
  });

  it("projects only selected token claims into the profile display", () => {
    const identity = profile(
      session({
        iss: config.issuer,
        secret: "do not include",
        scope: "openid",
      }),
    );
    expect(identity.access).toEqual({ iss: config.issuer, scope: "openid" });
    expect(identity.permissions).toEqual([]);
  });
});

it("rejects serving the compiled app at an unconfigured origin", () => {
  expect(() => requireAppOrigin(config.publicUrl, origin)).not.toThrow();
  expect(() =>
    requireAppOrigin(config.publicUrl, "https://other.example.org"),
  ).toThrow(/APP_PUBLIC_URL/);
});
