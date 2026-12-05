package example.oidc.configuration;

import jakarta.validation.constraints.AssertTrue;
import java.net.URI;
import java.util.Arrays;
import java.util.Objects;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties("demo")
@Validated
public record DemoSettings(
    String issuer, String clientId, String audience, String endpointOrigins) {
  // The configured issuer and optional origins bound server-side discovery and JWKS egress.
  boolean trustsEndpoint(URI uri) {
    return isHttps(uri)
        && (origin(URI.create(issuer)).equals(origin(uri))
            || Arrays.asList(origins()).contains(origin(uri)));
  }

  @AssertTrue(
      message = "Invalid OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_AUDIENCE or OIDC_ENDPOINT_ORIGINS")
  public boolean isTrustConfigurationValid() {
    return validHttps(issuer, false)
        && clientId != null
        && !clientId.isBlank()
        && audience != null
        && !audience.isBlank()
        && !audience.equals(clientId)
        && Arrays.stream(origins()).allMatch(value -> validHttps(value, true));
  }

  private String[] origins() {
    return Arrays.stream(Objects.toString(endpointOrigins, "").strip().split("\\s+"))
        .filter(value -> !value.isEmpty())
        .toArray(String[]::new);
  }

  private static String origin(URI uri) {
    return uri.getScheme()
        + "://"
        + uri.getHost()
        + (uri.getPort() == -1 || uri.getPort() == 443 ? "" : ":" + uri.getPort());
  }

  private static boolean validHttps(String value, boolean originOnly) {
    if (value == null) return false;
    try {
      var uri = URI.create(value);
      return isHttps(uri) && uri.getQuery() == null && (!originOnly || value.equals(origin(uri)));
    } catch (IllegalArgumentException ex) {
      return false;
    }
  }

  private static boolean isHttps(URI uri) {
    return "https".equals(uri.getScheme())
        && uri.getHost() != null
        && uri.getPort() != 0
        && uri.getPort() <= 65535
        && uri.getUserInfo() == null
        && uri.getFragment() == null;
  }
}
