using System.Text.Json;

namespace OidcDemo.Configuration;

// JWT Bearer handles caching. Bound each request to trusted HTTPS origins and check the metadata issuer.
internal sealed class TrustedOidcBackchannel(DemoSettings settings)
    : DelegatingHandler(new SocketsHttpHandler { AllowAutoRedirect = false })
{
    private readonly Uri _discovery = new(settings.Issuer.TrimEnd('/') + "/.well-known/openid-configuration");

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        if (request.RequestUri is null || !settings.TrustsEndpoint(request.RequestUri))
            throw new HttpRequestException("Untrusted OIDC backchannel endpoint.");

        var response = await base.SendAsync(request, cancellationToken);
        if (request.RequestUri != _discovery || !response.IsSuccessStatusCode) return response;

        try
        {
            var content = await response.Content.ReadAsStringAsync(cancellationToken);
            using var metadata = JsonDocument.Parse(content);
            if (!metadata.RootElement.TryGetProperty("issuer", out var issuer) ||
                issuer.ValueKind != JsonValueKind.String || issuer.GetString() != settings.Issuer)
                throw new HttpRequestException("OIDC discovery issuer does not match the configured issuer.");
            return response;
        }
        catch
        {
            response.Dispose();
            throw;
        }
    }
}
