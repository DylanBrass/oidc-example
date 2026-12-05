import { Component, computed, effect, inject, signal } from "@angular/core";
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { filter } from "rxjs";
import { navigation } from "../../core/navigation";
import { returnPath } from "../../core/auth/oidc";
import { SessionService } from "../../core/auth/session.service";
import { ApplicationErrors } from "../../shared/errors";

@Component({
  selector: "app-root",
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: "./shell.component.html",
})
export class App {
  protected readonly navigation = computed(() =>
    navigation.filter(([, , requirement]) =>
      requirement === true
        ? !!this.session.user()
        : !requirement || this.session.allows(requirement),
    ),
  );
  protected readonly session = inject(SessionService);
  protected readonly errors = inject(ApplicationErrors);
  protected readonly pending = signal(false);
  protected readonly failed = signal(false);
  private readonly router = inject(Router);
  private readonly navigated = signal(0);

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.navigated.update((count) => count + 1);
        this.errors.failed.set(false);
      });
    effect(() => {
      if (!this.navigated()) return;
      const data = this.router.routerState.snapshot.root.firstChild?.data;
      if (!data?.["protected"]) return;
      if (!this.session.user()) {
        void this.router.navigate(["/signin"], {
          queryParams: { return: this.router.url },
          replaceUrl: true,
        });
      } else if (
        data["permission"] &&
        !this.session.allows(data["permission"])
      ) {
        void this.router.navigateByUrl("/forbidden", { replaceUrl: true });
      }
    });
  }

  protected login() {
    const current = this.router.routerState.snapshot.root.firstChild;
    const destination =
      current?.routeConfig?.path === "signin"
        ? returnPath(current.queryParamMap.get("return"))
        : this.router.url;
    return this.run(() => this.session.login(destination));
  }

  protected logout() {
    return this.run(() => this.session.logout());
  }

  private async run(action: () => Promise<void>) {
    this.pending.set(true);
    this.failed.set(false);
    try {
      await action();
    } catch {
      this.failed.set(true);
    } finally {
      this.pending.set(false);
    }
  }
}
