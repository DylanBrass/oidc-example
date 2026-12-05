import { Component, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ApiService } from "../../core/api/api.service";
import { endpoints } from "../../core/api/endpoints";
import { ResultPanel } from "../../shared/result-panel/result-panel.component";

@Component({
  imports: [ResultPanel],
  templateUrl: "./public.component.html",
})
export class PublicPage {
  protected readonly endpoint = endpoints.public;
  protected readonly result = toSignal(
    inject(ApiService).execute(this.endpoint),
  );
}
