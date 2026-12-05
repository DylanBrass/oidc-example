import type { Endpoint } from "../api/endpoints";
import { useResponse } from "../api/useApi";
import { ResultPanel } from "../shared/ResultPanel";

export function MessagePage({ endpoint }: { endpoint: Endpoint }) {
  const result = useResponse(endpoint);
  return (
    <>
      <h1>{endpoint.title}</h1>
      <code>GET {endpoint.path}</code>
      <ResultPanel result={result} loading={!result} />
    </>
  );
}
