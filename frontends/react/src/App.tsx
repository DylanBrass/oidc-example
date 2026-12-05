import { Component, useEffect, useState, type ReactNode } from "react";
import {
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { endpoints } from "./api/endpoints";
import { navigation } from "./navigation";
import { can } from "./auth/token";
import { RequireAccess } from "./auth/RequireAccess";
import { login, logout } from "./auth/session";
import { useAuth } from "react-oidc-context";
import { returnPath } from "./auth/oidc";
import { Home } from "./features/Home";
import { MessagePage } from "./features/Messages";
import { Playground } from "./features/Playground";
import { Profile } from "./features/Profile";

function Header() {
  const auth = useAuth();
  const user = auth.user?.expired === false ? auth.user : null;
  const location = useLocation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const path = location.pathname + location.search + location.hash;
  async function run(action: () => Promise<void>) {
    setPending(true);
    setError("");
    try {
      await action();
    } catch {
      setError(
        "The identity provider is unavailable or the session operation failed.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <header>
      <div>
        <nav aria-label="Main navigation">
          {navigation
            .filter(([, , requirement]) =>
              requirement === true
                ? !!user
                : !requirement || can(user, requirement),
            )
            .map(([path, label]) => (
              <NavLink key={path} to={path} end>
                {label}
              </NavLink>
            ))}
        </nav>
        <div className="actions">
          <span role="status">
            {auth.isLoading
              ? "Restoring session…"
              : user
                ? "Signed in"
                : "Signed out"}
          </span>
          {user ? (
            <button disabled={pending} onClick={() => void run(logout)}>
              Log out
            </button>
          ) : (
            <>
              <button
                disabled={pending || auth.isLoading}
                onClick={() => void run(() => login(path))}
              >
                Log in
              </button>
            </>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        {!error && auth.error && !user && location.pathname !== "/callback" && (
          <p role="alert">
            The session could not be restored. Log in to continue.
          </p>
        )}
      </div>
    </header>
  );
}

function Callback() {
  const { error, isLoading: loading, user } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (loading) return;
    if (user) void navigate(returnPath(user.state), { replace: true });
    else history.replaceState(history.state, "", "/callback");
  }, [loading, navigate, user]);
  if (loading || user) return <p role="status">Completing sign-in…</p>;
  return (
    <>
      <h1>Authentication error</h1>
      <p role="alert">
        {error
          ? "The provider declined sign-in or could not be reached. Try logging in again."
          : "The sign-in callback has no active request."}
      </p>
    </>
  );
}

class PageBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <>
        <h1>Unexpected application error</h1>
        <p>Reload the application to try again.</p>
      </>
    ) : (
      this.props.children
    );
  }
}

export function App({ issuer }: { issuer: string }) {
  const location = useLocation();
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        <PageBoundary key={location.pathname}>
          <Routes>
            <Route index element={<Home issuer={issuer} />} />
            <Route
              path="public"
              element={<MessagePage endpoint={endpoints.public} />}
            />
            <Route
              path="protected"
              element={
                <RequireAccess>
                  <MessagePage endpoint={endpoints.protected} />
                </RequireAccess>
              }
            />
            {/* UI guards complement backend authorization. See docs/adapting-identity-providers.md. */}
            <Route
              path="customer"
              element={
                <RequireAccess permission="read:customer">
                  <MessagePage endpoint={endpoints.customer} />
                </RequireAccess>
              }
            />
            <Route
              path="admin"
              element={
                <RequireAccess permission="read:admin-messages">
                  <MessagePage endpoint={endpoints.admin} />
                </RequireAccess>
              }
            />
            <Route
              path="profile"
              element={
                <RequireAccess>
                  <Profile />
                </RequireAccess>
              }
            />
            <Route path="playground" element={<Playground />} />
            <Route path="callback" element={<Callback />} />
            <Route path="*" element={<h1>404 · Page not found</h1>} />
          </Routes>
        </PageBoundary>
      </main>
    </>
  );
}
