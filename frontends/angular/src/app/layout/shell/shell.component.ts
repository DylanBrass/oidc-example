import {
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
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
import { AuthService } from "../../core/auth/auth.service";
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
        ? this.auth.isAuthenticated()
        : !requirement || this.auth.hasPermission(requirement),
    ),
  );
  protected readonly auth = inject(AuthService);
  protected readonly errors = inject(ApplicationErrors);
  protected readonly pending = signal(false);
  protected readonly failed = signal(false);
  private readonly router = inject(Router);
  private loggingOut = false;

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.errors.failed.set(false);
      });
    effect(() => {
      if (!this.auth.expirations()) return;
      untracked(() => {
        const path =
          this.router.routerState.snapshot.root.firstChild?.routeConfig?.path;
        if (path === "callback" || path === "signin" || this.loggingOut) return;
        void this.router.navigate(["/signin"], {
          queryParams: { return: returnPath(this.router.url) },
          replaceUrl: true,
        });
      });
    });
  }

  protected login() {
    const current = this.router.routerState.snapshot.root.firstChild;
    const destination =
      current?.routeConfig?.path === "signin"
        ? returnPath(current.queryParamMap.get("return"))
        : this.router.url;
    return this.run(() => this.auth.login(destination));
  }

  protected logout() {
    return this.run(async () => {
      this.loggingOut = true;
      let redirecting = false;
      try {
        redirecting = await this.auth.logout();
      } finally {
        this.loggingOut = false;
        if (!redirecting)
          await this.router.navigateByUrl("/", { replaceUrl: true });
      }
    });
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
