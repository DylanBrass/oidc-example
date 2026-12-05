import { Component, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute } from "@angular/router";
import { ApiService } from "../../core/api/api.service";
import type { Endpoint } from "../../core/api/endpoints";
import { ResultPanel } from "../../shared/result-panel/result-panel.component";

@Component({
  imports: [ResultPanel],
  templateUrl: "./message.component.html",
})
export class MessagePage {
  protected readonly endpoint: Endpoint =
    inject(ActivatedRoute).snapshot.data["endpoint"];
  protected readonly result = toSignal(
    inject(ApiService).execute(this.endpoint),
  );
}
