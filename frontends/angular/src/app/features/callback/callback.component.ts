import { Component, inject, signal, type OnInit } from "@angular/core";
import { Router } from "@angular/router";
import { SessionService } from "../../core/auth/session.service";

@Component({
  templateUrl: "./callback.component.html",
})
export class CallbackPage implements OnInit {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly failed = signal(false);

  async ngOnInit() {
    try {
      await this.router.navigateByUrl(await this.session.finish(), {
        replaceUrl: true,
      });
    } catch {
      await this.router.navigateByUrl("/callback", { replaceUrl: true });
      this.failed.set(true);
    }
  }
}
