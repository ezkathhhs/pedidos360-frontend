import { Injectable, signal, computed } from '@angular/core';

export interface GameEvent {
  id: string;
  tipo: 'CLIC_JUEGO' | 'ALERTA_FRAUDE' | 'COMPRA' | string;
  juego: string;
  detalle: string;
  timestamp: string;
}

@Injectable({ providedIn: 'root' })
export class TelemetryService {
  private socket: WebSocket | null = null;
  private readonly wsUrl = 'wss://6x0dbd4se5.execute-api.us-east-1.amazonaws.com/production/';

  connected = signal<boolean>(false);
  events = signal<GameEvent[]>([]);

  totalInteractions = computed(() => this.events().length);

  antifraudAlerts = computed(() =>
    this.events().filter(e => e.tipo === 'ALERTA_FRAUDE' || e.detalle.includes('429')).length
  );

  topGames = computed(() => {
    const counts: Record<string, number> = {};
    for (const ev of this.events()) {
      if (ev.juego) counts[ev.juego] = (counts[ev.juego] || 0) + 1;
    }
    return Object.entries(counts)
      .map(([name, views]) => ({ name, views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 5);
  });

  connect(userId: string = 'admin'): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) return;

    this.socket = new WebSocket(`${this.wsUrl}?userId=${encodeURIComponent(userId)}`);

    this.socket.onopen = () => this.connected.set(true);
    this.socket.onclose = () => this.connected.set(false);
    this.socket.onerror = () => this.connected.set(false);

    this.socket.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data);
        const nuevoEvento: GameEvent = {
          id: data.id || crypto.randomUUID(),
          tipo: data.tipo || (data.estado === 'BLOQUEADO_429' ? 'ALERTA_FRAUDE' : 'CLIC_JUEGO'),
          juego: data.juego || data.id_camion || 'Juego Desconocido',
          detalle: data.detalle || data.estado || 'Interacción en tiempo real',
          timestamp: new Date().toLocaleTimeString()
        };
        this.events.update(list => [nuevoEvento, ...list].slice(0, 50));
      } catch {
        // Ignora mensajes que no sean JSON
      }
    };
  }

  disconnect(): void {
    this.socket?.close();
    this.socket = null;
    this.connected.set(false);
  }
}
