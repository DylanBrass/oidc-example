package example.oidc.presentationlayer;

import example.oidc.configuration.DemoSettings;
import java.util.Map;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class InfoController {
  private final DemoSettings settings;

  public InfoController(DemoSettings settings) {
    this.settings = settings;
  }

  @RequestMapping(
      value = "/api/info",
      method = {RequestMethod.GET, RequestMethod.HEAD})
  Info info() {
    return new Info("Spring Boot", settings.issuer());
  }

  @RequestMapping(
      value = "/api/health",
      method = {RequestMethod.GET, RequestMethod.HEAD})
  Map<String, String> health() {
    return Map.of("status", "up");
  }

  record Info(String framework, String provider) {}
}
