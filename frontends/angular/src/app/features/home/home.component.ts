import { Component, computed, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ApiService } from "../../core/api/api.service";
import { backendInfo } from "../../core/api/client";
import { infoEndpoint } from "../../core/api/endpoints";
import { AuthService } from "../../core/auth/auth.service";
import { PUBLIC_CONFIG } from "../../core/config";

@Component({
  templateUrl: "./home.component.html",
})
export class HomePage {
  protected readonly config = inject(PUBLIC_CONFIG);
  protected readonly session = inject(AuthService);
  protected readonly response = toSignal(
    inject(ApiService).execute(infoEndpoint),
  );
  protected readonly info = computed(() => {
    const result = this.response();
    return result && backendInfo(result);
  });
}
