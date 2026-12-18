import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Producto { id: number; nombre: string; precio: number; descripcion?: string; icono?: string; }
export interface CartItem { producto: Producto; cantidad: number; }

@Injectable({ providedIn: 'root' })
export class ApiCartService {
  private http = inject(HttpClient);
  private readonly apiUrl = 'https://8yrm3911wk.execute-api.us-east-1.amazonaws.com/api';

  items = signal<CartItem[]>([]);
  totalCount = computed(() => this.items().reduce((acc, item) => acc + item.cantidad, 0));
  totalPrice = computed(() => this.items().reduce((acc, item) => acc + (item.producto.precio * item.cantidad), 0));

  obtenerProductos(): Observable<Producto[]> {
    return this.http.get<Producto[]>(`${this.apiUrl}/productos`);
  }

  agregarAlCarrito(producto: Producto) {
    this.items.update(actuales => {
      const existe = actuales.find(i => i.producto.id === producto.id);
      if (existe) return actuales.map(i => i.producto.id === producto.id ? { ...i, cantidad: i.cantidad + 1 } : i);
      return [...actuales, { producto, cantidad: 1 }];
    });
  }

  disminuirDelCarrito(productoId: number) {
    this.items.update(actuales =>
      actuales.map(i => i.producto.id === productoId ? { ...i, cantidad: i.cantidad - 1 } : i).filter(i => i.cantidad > 0)
    );
  }

  limpiarCarrito() { this.items.set([]); }

  procesarCompraCarrito(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/carrito/comprar`, payload);
  }

  crearOrdenAsincrona(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/orders/create`, payload, { responseType: 'text' });
  }

  // Kafka Analítica -> DynamoDB -> Dashboard en vivo
  registrarInteraccion(clientId: string, itemId: string, action: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/interacciones`, {
      clientId, itemId, action, category: 'retro', productType: 'fisico'
    }, { responseType: 'text' });
  }

  // Motor de Recomendaciones
  obtenerMasComprados(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/recomendaciones/top-comprados`);
  }

  obtenerRecomendaciones(usuarioId: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/recomendaciones/${encodeURIComponent(usuarioId)}`);
  }

  // Pagos Webpay Plus + Antifraude (429)
  iniciarPagoWebpay(payload: { clientId: string; amount: number; transactionId: string }): Observable<any> {
    return this.http.post(`${this.apiUrl}/pagos/iniciar`, payload);
  }
}
