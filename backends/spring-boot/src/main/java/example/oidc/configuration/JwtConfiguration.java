package example.oidc.configuration;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.RemoteKeySourceException;
import com.nimbusds.jose.proc.DefaultJOSEObjectTypeVerifier;
import java.net.URI;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.security.oauth2.server.resource.autoconfigure.OAuth2ResourceServerProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwtAudienceValidator;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtDecoderInitializationException;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.SupplierJwtDecoder;
import org.springframework.web.client.RestClient;
import java.util.Arrays;

@Configuration(proxyBeanMethods = false)
class JwtConfiguration {
  @Bean
  JwtDecoder jwtDecoder(
      OAuth2ResourceServerProperties properties, @Value("${demo.client-id}") String clientId) {
    OAuth2ResourceServerProperties.Jwt jwt = properties.getJwt();
    String issuer = jwt.getIssuerUri();
    URI issuerUri = URI.create(issuer);
    if (!https(issuerUri)
            || issuerUri.getQuery() != null
            || clientId.isBlank()
            || jwt.getAudiences().size() != 1
            || jwt.getAudiences().getFirst().isBlank())
      throw new IllegalArgumentException("Invalid OIDC_ISSUER, OIDC_CLIENT_ID or OIDC_AUDIENCE");

    JwtDecoder lazy = new SupplierJwtDecoder(() -> decoder(jwt, clientId));
    return encoded -> {
      try {
        return lazy.decode(encoded);
      } catch (JwtDecoderInitializationException | JwtException failure) {
        // Keep the API challenge when issuer metadata or signing keys are unavailable.
        if (!(failure instanceof JwtDecoderInitializationException)
            && !(failure.getCause() instanceof RemoteKeySourceException)) throw failure;
        throw new BadJwtException("Access token could not be validated.", failure);
      }
    };
  }

  private static NimbusJwtDecoder decoder(OAuth2ResourceServerProperties.Jwt jwt, String clientId) {
    String issuer = jwt.getIssuerUri();
    // Security 7.2 issuer discovery can pass a plaintext JWKS URI to its HTTP client.
    // Bind the issuer and check HTTPS before handing key retrieval to Nimbus.
    SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
    requestFactory.setConnectTimeout(Duration.ofSeconds(3));
    requestFactory.setReadTimeout(Duration.ofSeconds(6));
    Discovery metadata =
        RestClient.builder()
            .requestFactory(requestFactory)
            .build()
            .get()
            .uri(issuer.replaceAll("/$", "") + "/.well-known/openid-configuration")
            .retrieve()
            .body(Discovery.class);
    if (metadata == null || !issuer.equals(metadata.issuer()) || !https(metadata.jwksUri()))
      throw new IllegalArgumentException("Invalid OIDC discovery issuer or JWKS endpoint");

    NimbusJwtDecoder decoder =
        NimbusJwtDecoder.withJwkSetUri(metadata.jwksUri().toString())
            .jwsAlgorithms(
                algorithms ->
                    jwt.getJwsAlgorithms()
                        .forEach(name -> algorithms.add(SignatureAlgorithm.valueOf(name))))
            .jwtProcessorCustomizer(
                processor ->
                    processor.setJWSTypeVerifier(
                        new DefaultJOSEObjectTypeVerifier<>(
                            null,
                            JOSEObjectType.JWT,
                            new JOSEObjectType("at+jwt"),
                            new JOSEObjectType("application/at+jwt"))))
            .build();

    JwtTimestampValidator lifetime = new JwtTimestampValidator(Duration.ofSeconds(30));
    lifetime.setAllowEmptyExpiryClaim(false);
    decoder.setJwtValidator(
            new DelegatingOAuth2TokenValidator<>(
                    new JwtIssuerValidator(issuer),
                    new JwtAudienceValidator(
                            jwt.getAudiences().getFirst()),
                    lifetime,
                    new JwtClaimValidator<>(
                            "sub",
                            value -> value instanceof String subject
                                    && !subject.isBlank()),

                    // Authentik-specific access token validation.
                    new JwtClaimValidator<Object>(
                            "azp", clientId::equals),

                    new JwtClaimValidator<Object>(
                            "uid",
                            value -> value instanceof String uid
                                    && !uid.isBlank()),

                    new JwtClaimValidator<Object>(
                            "scope",
                            value -> value instanceof String scope
                                    && Arrays.asList(scope.split("\\s+"))
                                    .contains("oidc_demo"))
            )
    );
    return decoder;
  }

  private static boolean https(URI uri) {
    return uri != null
        && "https".equals(uri.getScheme())
        && uri.getHost() != null
        && uri.getUserInfo() == null
        && uri.getFragment() == null
        && uri.getPort() != 0
        && uri.getPort() <= 65535;
  }

  private record Discovery(String issuer, @JsonProperty("jwks_uri") URI jwksUri) {}
}
