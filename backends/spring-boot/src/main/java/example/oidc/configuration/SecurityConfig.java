package example.oidc.configuration;

import example.oidc.businesslayer.Permissions;
import example.oidc.presentationlayer.ApiProblems;
import jakarta.servlet.DispatcherType;
import java.util.Collection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;

@Configuration(proxyBeanMethods = false)
class SecurityConfig {
  @Bean
  SecurityFilterChain security(HttpSecurity http, ApiProblems problems) throws Exception {
    var paths = PathPatternRequestMatcher.withDefaults();
    var publicRequests =
        new OrRequestMatcher(
            paths.matcher(HttpMethod.GET, "/api/health"),
                paths.matcher(HttpMethod.HEAD, "/api/health"),
            paths.matcher(HttpMethod.GET, "/api/info"), paths.matcher(HttpMethod.HEAD, "/api/info"),
            paths.matcher(HttpMethod.GET, "/api/messages/public"),
                paths.matcher(HttpMethod.HEAD, "/api/messages/public"));
    var bearer = new BearerTokenAuthenticationConverter();
    var jwtAuthentication = new JwtAuthenticationConverter();
    // Adapt the claim name here if the provider emits the same permissions under a different name.
    // See docs/adapting-identity-providers.md.
    var permissions = new JwtGrantedAuthoritiesConverter();
    permissions.setAuthoritiesClaimName("permissions");
    permissions.setAuthorityPrefix("");
    jwtAuthentication.setJwtGrantedAuthoritiesConverter(
        jwt ->
            jwt.getClaims().get("permissions") instanceof Collection<?> values
                    && values.stream().allMatch(String.class::isInstance)
                ? permissions.convert(jwt)
                : java.util.List.of());

    // Keep application authorization here, even when the SPA guards the same routes.
    return http.csrf(AbstractHttpConfigurer::disable)
        .requestCache(AbstractHttpConfigurer::disable)
        .sessionManagement(
            sessions -> sessions.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(
            auth ->
                auth.dispatcherTypeMatchers(DispatcherType.ERROR)
                    .permitAll()
                    .requestMatchers(publicRequests)
                    .permitAll()
                    .requestMatchers("/api/messages/protected/customer")
                    .hasAuthority(Permissions.CUSTOMER)
                    .requestMatchers("/api/messages/admin")
                    .hasAuthority(Permissions.ADMIN)
                    .anyRequest()
                    .authenticated())
        .oauth2ResourceServer(
            resource ->
                resource
                    .authenticationConverter(
                        request -> publicRequests.matches(request) ? null : bearer.convert(request))
                    .authenticationEntryPoint(
                        (request, response, failure) -> problems.write(response, 401))
                    .accessDeniedHandler(
                        (request, response, failure) -> problems.write(response, 403))
                    .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthentication)))
        .build();
  }
}
