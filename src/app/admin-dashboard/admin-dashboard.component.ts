import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MsalService } from '@azure/msal-angular';
import { TelemetryService } from '../core/telemetry.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div style="background:#0f172a; color:#f8fafc; min-height:100vh; padding:2rem; font-family:Roboto,sans-serif;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2rem;">
        <div>
          <h1 style="margin:0; font-size:1.8rem;">Pedidos360 — Analítica Gaming en Tiempo Real</h1>
          <p style="margin:0.3rem 0 0; color:#94a3b8;">Pipeline: Kafka → DynamoDB Streams → Lambda → WebSocket</p>
        </div>
        <div style="display:flex; gap:1rem; align-items:center;">
          <span [style.background]="telemetry.connected() ? '#16a34a' : '#dc2626'"
                style="padding:0.4rem 0.9rem; border-radius:999px; font-weight:600; font-size:0.85rem;">
            {{ telemetry.connected() ? '● WebSocket Conectado' : '● Desconectado' }}
          </span>
          <a routerLink="/" style="color:#38bdf8; text-decoration:none; font-weight:500;">← Volver a la Tienda</a>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:1.5rem; margin-bottom:2rem;">
        <div style="background:#1e293b; padding:1.5rem; border-radius:12px; border:1px solid #334155;">
          <div style="color:#94a3b8; font-size:0.9rem;">Interacciones en Vivo</div>
          <div style="font-size:2.4rem; font-weight:700; color:#38bdf8; margin-top:0.5rem;">
            {{ telemetry.totalInteractions() }}
          </div>
        </div>

        <div style="background:#1e293b; padding:1.5rem; border-radius:12px; border:1px solid #334155;">
          <div style="color:#94a3b8; font-size:0.9rem;">Alertas Antifraude (429)</div>
          <div style="font-size:2.4rem; font-weight:700; color:#f87171; margin-top:0.5rem;">
            {{ telemetry.antifraudAlerts() }}
          </div>
        </div>

        <div style="background:#1e293b; padding:1.5rem; border-radius:12px; border:1px solid #334155;">
          <div style="color:#94a3b8; font-size:0.9rem;">Top Juegos Más Vistos</div>
          <ul style="list-style:none; padding:0; margin:0.6rem 0 0;">
            @for (game of telemetry.topGames(); track game.name) {
              <li style="display:flex; justify-content:space-between; padding:0.25rem 0; border-bottom:1px solid #334155;">
                <span>{{ game.name }}</span>
                <strong style="color:#34d399;">{{ game.views }}</strong>
              </li>
            } @empty {
              <li style="color:#64748b; font-size:0.9rem;">Esperando eventos...</li>
            }
          </ul>
        </div>
      </div>

      <div style="background:#1e293b; padding:1.5rem; border-radius:12px; border:1px solid #334155;">
        <h2 style="margin:0 0 1rem; font-size:1.2rem;">Flujo de Eventos en Vivo</h2>
        @for (ev of telemetry.events(); track ev.id) {
          <div style="display:flex; justify-content:space-between; padding:0.75rem; margin-bottom:0.5rem; background:#0f172a; border-radius:8px;">
            <div>
              <strong [style.color]="ev.tipo === 'ALERTA_FRAUDE' ? '#f87171' : '#38bdf8'">[{{ ev.tipo }}]</strong>
              <span style="margin-left:0.5rem;">{{ ev.juego }} — {{ ev.detalle }}</span>
            </div>
            <span style="color:#64748b; font-size:0.85rem;">{{ ev.timestamp }}</span>
          </div>
        } @empty {
          <p style="color:#64748b;">Aún no llegan eventos desde DynamoDB / Kafka.</p>
        }
      </div>
    </div>
  `
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
  telemetry = inject(TelemetryService);
  private msal = inject(MsalService);

  ngOnInit(): void {
    const user = this.msal.instance.getActiveAccount()?.username || 'admin';
    this.telemetry.connect(user);
  }

  ngOnDestroy(): void {
    this.telemetry.disconnect();
  }
}
