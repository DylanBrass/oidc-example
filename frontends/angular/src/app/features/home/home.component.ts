import { Component, computed, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ApiService } from "../../core/api/api.service";
import { backendInfo } from "../../core/api/client";
import { infoEndpoint } from "../../core/api/endpoints";
import { SessionService } from "../../core/auth/session.service";
import { PUBLIC_CONFIG } from "../../core/config";

@Component({
  templateUrl: "./home.component.html",
})
export class HomePage {
  protected readonly config = inject(PUBLIC_CONFIG);
  protected readonly session = inject(SessionService);
  protected readonly response = toSignal(
    inject(ApiService).execute(infoEndpoint),
  );
  protected readonly info = computed(() => {
    const result = this.response();
    return result && backendInfo(result);
  });
}
