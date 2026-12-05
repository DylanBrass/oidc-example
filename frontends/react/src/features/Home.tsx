import { backendInfo } from "../api/client";
import { infoEndpoint } from "../api/endpoints";
import { useResponse } from "../api/useApi";
import { useSession } from "../auth/session";

export function Home({ issuer }: { issuer: string }) {
  const { user, loading } = useSession();
  const response = useResponse(homeInfo);
  const info = response && backendInfo(response);
  return (
    <>
      <h1>OIDC Reference</h1>
      <p>
        Explore OAuth 2.0, OpenID Connect, PKCE, and single sign-on. Use the API
        Playground to see which requests the resource server allows.
      </p>
      <dl>
        <dt>Frontend</dt>
        <dd>React</dd>
        <dt>Backend</dt>
        <dd>
          {info?.framework ?? (response ? "Backend unavailable" : "Loading…")}
        </dd>
        <dt>Identity provider</dt>
        <dd>{issuer}</dd>
        <dt>Authentication</dt>
        <dd>
          {loading ? "Restoring session…" : user ? "Signed in" : "Signed out"}
        </dd>
      </dl>
      {info && info.provider !== issuer && (
        <p role="alert">Frontend and backend provider configurations differ.</p>
      )}
    </>
  );
}

const homeInfo = { ...infoEndpoint, title: "Backend information" };
