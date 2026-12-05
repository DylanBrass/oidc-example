namespace OidcDemo.Configuration;

public sealed record DemoSettings(string Issuer, string ClientId, string Audience, string[] EndpointOrigins)
{
    public bool IsValid() =>
        Uri.TryCreate(Issuer, UriKind.Absolute, out var issuer) && IsHttps(issuer) &&
        issuer.Query.Length == 0 && issuer.Fragment.Length == 0 &&
        !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(Audience) &&
        Audience != ClientId &&
        EndpointOrigins.All(origin => Uri.TryCreate(origin, UriKind.Absolute, out var uri) &&
            IsHttps(uri) && uri.Fragment.Length == 0 && origin == uri.GetLeftPart(UriPartial.Authority));

    public bool TrustsEndpoint(Uri uri) =>
        IsHttps(uri) && uri.Fragment.Length == 0 &&
        (uri.GetLeftPart(UriPartial.Authority) == new Uri(Issuer).GetLeftPart(UriPartial.Authority) ||
            EndpointOrigins.Contains(uri.GetLeftPart(UriPartial.Authority), StringComparer.Ordinal));

    private static bool IsHttps(Uri uri) => uri.Scheme == Uri.UriSchemeHttps &&
        uri.Host.Length > 0 && uri.Port != 0 && uri.UserInfo.Length == 0;
}
