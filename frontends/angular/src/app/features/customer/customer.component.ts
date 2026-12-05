import { Component, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ApiService } from "../../core/api/api.service";
import { endpoints } from "../../core/api/endpoints";
import { ResultPanel } from "../../shared/result-panel/result-panel.component";

@Component({
  imports: [ResultPanel],
  templateUrl: "./customer.component.html",
})
export class CustomerPage {
  private readonly api = inject(ApiService);
  protected readonly customer = endpoints.customer;
  protected readonly publicMessage = endpoints.public;
  protected readonly customerResult = toSignal(this.api.execute(this.customer));
  protected readonly publicResult = toSignal(
    this.api.execute(this.publicMessage),
  );
}
