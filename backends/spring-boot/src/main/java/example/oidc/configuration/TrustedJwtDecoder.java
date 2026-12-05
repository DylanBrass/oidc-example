package example.oidc.configuration;

import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.proc.DefaultJOSEObjectTypeVerifier;
import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtAudienceValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtDecoderInitializationException;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.SupplierJwtDecoder;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

@Configuration(proxyBeanMethods = false)
class TrustedJwtDecoder {
  private static final OAuth2Error INVALID = new OAuth2Error("invalid_token");

  @Bean
  JwtDecoder jwtDecoder(DemoSettings settings) {
    var lazyDecoder = new SupplierJwtDecoder(() -> createDecoder(settings));
    return encoded -> {
      try {
        return lazyDecoder.decode(encoded);
      } catch (JwtDecoderInitializationException | JwtException exception) {
        throw new BadJwtException("Access token could not be validated.", exception);
      }
    };
  }

  private static NimbusJwtDecoder createDecoder(DemoSettings settings) {
    // Spring Security 7.2 exposes RestOperations for discovery and JWKS. No redirects can bypass
    // the origin check.
    var factory =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
    factory.setReadTimeout(Duration.ofSeconds(6));
    var metadata = new RestTemplate(factory);
    metadata
        .getInterceptors()
        .add(
            (request, body, execution) -> {
              if (!settings.trustsEndpoint(request.getURI()))
                throw new ResourceAccessException(
                    "Untrusted OIDC metadata or signing-key endpoint.");
              return execution.execute(request, body);
            });
    var decoder =
        NimbusJwtDecoder.withIssuerLocation(settings.issuer())
            .restOperations(metadata)
            .jwsAlgorithm(SignatureAlgorithm.RS256)
            .jwtProcessorCustomizer(
                processor ->
                    processor.setJWSTypeVerifier(
                        new DefaultJOSEObjectTypeVerifier<>(
                            null,
                            JOSEObjectType.JWT,
                            new JOSEObjectType("at+jwt"),
                            new JOSEObjectType("application/at+jwt"))))
            .build();
    decoder.setJwtValidator(validators(settings));
    return decoder;
  }

  private static OAuth2TokenValidator<Jwt> validators(DemoSettings settings) {
    var lifetime = new JwtTimestampValidator(Duration.ofSeconds(30));
    lifetime.setAllowEmptyExpiryClaim(false);
    return new DelegatingOAuth2TokenValidator<>(
        new JwtIssuerValidator(settings.issuer()),
        new JwtAudienceValidator(settings.audience()),
        lifetime,
        // The issuer must reserve the API audience for access tokens. See
        // docs/adapting-identity-providers.md.
        jwt ->
            jwt.getSubject() != null
                    && !jwt.getSubject().isBlank()
                    && jwt.getAudience() != null
                    && !jwt.getAudience().contains(settings.clientId())
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(INVALID));
  }
}
