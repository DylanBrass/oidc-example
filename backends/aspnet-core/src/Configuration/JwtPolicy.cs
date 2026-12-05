using System.Text.Json;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using OidcDemo.PresentationLayer;

namespace OidcDemo.Configuration;

internal static class JwtPolicy
{
    public static JwtBearerEvents Events(DemoSettings settings) => new()
    {
        OnTokenValidated = context =>
        {
            if (context.SecurityToken is not JsonWebToken token ||
                string.IsNullOrWhiteSpace(token.Subject))
            {
                context.Fail("Expected a user access token for this API.");
                return Task.CompletedTask;
            }

            // JWT Bearer projects string arrays and scalars to claims. Check shape before native policy evaluation.
            // To adapt the claim name, update this check and Program.cs. See docs/adapting-identity-providers.md.
            using var payload = JsonDocument.Parse(Base64UrlEncoder.DecodeBytes(token.EncodedPayload));
            var claims = payload.RootElement;

            if (ReadString(claims, "azp") != settings.ClientId ||
                string.IsNullOrWhiteSpace(ReadString(claims, "uid")) ||
                !(ReadString(claims, "scope") ?? "")
                    .Split(' ', StringSplitOptions.RemoveEmptyEntries)
                    .Contains("oidc_demo", StringComparer.Ordinal))
            {
                context.Fail("Expected an Authentik access token.");
                return Task.CompletedTask;
            }
            var properties = payload.RootElement.EnumerateObject()
                .Where(property => property.NameEquals("permissions")).ToArray();
            var valid = properties.Length == 1 && properties[0].Value.ValueKind == JsonValueKind.Array &&
                properties[0].Value.EnumerateArray().All(item => item.ValueKind == JsonValueKind.String);
            foreach (var identity in context.Principal!.Identities)
                foreach (var permission in identity.Claims.Where(c =>
                    string.Equals(c.Type, "permissions", StringComparison.OrdinalIgnoreCase) &&
                    (!valid || c.Type != "permissions")).ToArray())
                    identity.RemoveClaim(permission);
            return Task.CompletedTask;
        },
        OnChallenge = context =>
        {
            context.HandleResponse();
            context.Response.Headers.WWWAuthenticate = "Bearer";
            return ApiProblems.WriteAsync(context.HttpContext, 401);
        },
        OnForbidden = context => ApiProblems.WriteAsync(context.HttpContext, 403)
    };

    private static string? ReadString(
        JsonElement claims, string name)
    {
        return claims.TryGetProperty(name, out var value) &&
               value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;
    }
}
