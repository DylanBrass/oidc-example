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
            if (context.SecurityToken is not JsonWebToken token || string.IsNullOrWhiteSpace(token.Subject))
            {
                context.Fail("Expected a user access token for this API.");
                return Task.CompletedTask;
            }

            using var payload = JsonDocument.Parse(Base64UrlEncoder.DecodeBytes(token.EncodedPayload));
            if (!IsAccessToken(token, payload.RootElement, settings.ClientId))
            {
                context.Fail("Expected a user access token for this API.");
                return Task.CompletedTask;
            }

            // JWT Bearer projects string arrays and scalars to claims. Check shape before native policy evaluation.
            // To adapt the claim name, update this check and Program.cs. See docs/adapting-identity-providers.md.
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

    // The issuer must reserve the API audience for access tokens. Reject any token for the SPA.
    // Raw claims are available for adaptations in docs/adapting-identity-providers.md.
    private static bool IsAccessToken(JsonWebToken token, JsonElement claims, string clientId)
    {
        return !token.Audiences.Contains(clientId, StringComparer.Ordinal);
    }
}
