import { Component, inject, signal } from "@angular/core";
import { endpoints } from "../../core/api/endpoints";
import { SessionService } from "../../core/auth/session.service";
import { RequestCard } from "../../shared/request-card/request-card.component";

@Component({
  imports: [RequestCard],
  templateUrl: "./playground.component.html",
})
export class PlaygroundPage {
  protected readonly session = inject(SessionService);
  protected readonly endpoints = Object.values(endpoints);
  protected readonly omit = signal(false);
}
