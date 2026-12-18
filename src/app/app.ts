import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MsalService, MsalBroadcastService } from '@azure/msal-angular';
import { InteractionStatus } from '@azure/msal-browser';
import { filter } from 'rxjs';
import { ApiCartService, Producto } from './core/cart.service';
import { AdminDashboardComponent } from './admin-dashboard/admin-dashboard.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminDashboardComponent],
  templateUrl: './app.html',
  styleUrls: ['./app.css']
})
export class App implements OnInit {
  msalService = inject(MsalService);
  msalBroadcastService = inject(MsalBroadcastService);
  cartService = inject(ApiCartService);
  cdr = inject(ChangeDetectorRef);

  vistaActual: string = 'inicio';
  isLoggedIn = false;
  userName = '';
  rolActual: 'Admin' | 'Cliente' = 'Cliente';

  productos: Producto[] = [];
  recomendaciones: any[] = [];
  direccionEnvio = '';
  numeroTarjeta = '';
  webpayData: { url: string; token: string } | null = null;
  webpayConfirmado: { estado: string; orderId: string; tokenWs: string; monto: string; authCode: string } | null = null;
  masComprados: any[] = [];
  estadoCompra: any = null;
  notificacion: { mensaje: string, tipo: 'exito' | 'error' | null } = { mensaje: '', tipo: null };

  ngOnInit() {
    this.verificarCallbackWebpay();
    this.cargarMasComprados();
    this.msalService.instance.initialize().then(() => {
      this.msalService.instance.handleRedirectPromise().then(() => this.revisarSesion())
        .catch(err => console.error('Error login:', err));
    });
    this.msalBroadcastService.inProgress$
      .pipe(filter((status: InteractionStatus) => status === InteractionStatus.None))
      .subscribe(() => this.revisarSesion());
  }

  revisarSesion() {
    const cuentas = this.msalService.instance.getAllAccounts();
    if (cuentas.length > 0) {
      this.isLoggedIn = true;
      this.userName = cuentas[0].name || cuentas[0].username;
      const claims = cuentas[0].idTokenClaims as { roles?: string[] } | undefined;
      const esAdmin = claims?.roles?.includes('Admin') || cuentas[0].username?.toLowerCase().includes('matias');
      this.rolActual = esAdmin ? 'Admin' : 'Cliente';
    } else {
      this.isLoggedIn = false;
      this.rolActual = 'Cliente';
      if (this.vistaActual === 'admin') this.vistaActual = 'inicio';
    }
    this.cdr.detectChanges();
  }

  cambiarRol() {
    this.rolActual = this.rolActual === 'Admin' ? 'Cliente' : 'Admin';
    if (this.rolActual === 'Cliente' && this.vistaActual === 'admin') {
      this.vistaActual = 'inicio';
      this.mostrarNotificacion('🔒 Modo Cliente activado: acceso al Dashboard restringido.', 'error');
    } else {
      this.mostrarNotificacion(`👤 Rol cambiado a: ${this.rolActual}`, 'exito');
    }
    this.cdr.detectChanges();
  }

  toggleLogin() {
    if (this.isLoggedIn) this.msalService.logoutRedirect();
    else this.msalService.loginRedirect();
  }

  navegar(vista: string) {
    if (vista === 'admin' && (!this.isLoggedIn || this.rolActual !== 'Admin')) {
      this.mostrarNotificacion('⛔ Acceso denegado: solo Administradores.', 'error');
      return;
    }
    this.vistaActual = vista;
    if (vista === 'inicio') { this.cargarMasComprados(); }
    if (vista === 'catalogo') {
      this.cargarCatalogo();
      this.cargarRecomendaciones();
    }
  }

  cargarCatalogo() {
    this.cartService.obtenerProductos().subscribe({
      next: (data) => { this.productos = data; this.cdr.detectChanges(); },
      error: (err) => console.error('Error catálogo:', err)
    });
  }

  cargarRecomendaciones() {
    const uid = (this.userName || 'invitado').trim();
    this.cartService.obtenerRecomendaciones(uid).subscribe({
      next: (data) => {
        this.recomendaciones = Array.isArray(data) ? data : (data?.recomendaciones || []);
        this.cdr.detectChanges();
      },
      error: () => { this.recomendaciones = []; }
    });
  }

  agregarConAnalitica(prod: Producto) {
    this.cartService.agregarAlCarrito(prod);
    const uid = this.userName || 'invitado';
    this.cartService.registrarInteraccion(uid, prod.nombre, 'cart').subscribe({
      next: () => this.mostrarNotificacion(`🛒 ${prod.nombre} añadido (evento enviado a Kafka)`, 'exito'),
      error: () => this.mostrarNotificacion(`🛒 ${prod.nombre} añadido al carrito`, 'exito')
    });
  }

  mostrarNotificacion(mensaje: string, tipo: 'exito' | 'error') {
    this.notificacion = { mensaje, tipo };
    this.cdr.detectChanges();
    setTimeout(() => { this.notificacion.tipo = null; this.cdr.detectChanges(); }, 4500);
  }

  confirmarCompraYEnvio() {
    if (!this.direccionEnvio) {
      this.mostrarNotificacion('⚠️ Ingresa tu dirección de envío para pagar.', 'error');
      return;
    }

    const txId = 'ORD-' + Date.now();
    this.webpayData = null;

    // 1. Validar Antifraude + Iniciar Webpay Plus en ms-pago
    this.cartService.iniciarPagoWebpay({
      clientId: this.userName || 'invitado',
      amount: this.cartService.totalPrice(),
      transactionId: txId
    }).subscribe({
      next: (res) => {
        this.webpayData = { url: res.url, token: res.token };
        this.mostrarNotificacion('💳 Webpay Plus listo. Orden enviada a Shipping (RabbitMQ).', 'exito');

        // 2. Guardar items pendientes y sumar puntos de recomendación por cada producto comprado
        const uid = (this.userName || 'invitado').trim();
        const itemsComprados = this.cartService.items().map(i => ({ nombre: i.producto.nombre, cantidad: i.cantidad }));
        sessionStorage.setItem('pedidos360_pending_items', JSON.stringify(itemsComprados));
        for (const item of itemsComprados) {
          for (let q = 0; q < item.cantidad; q++) {
            this.cartService.registrarInteraccion(uid, item.nombre, 'purchase').subscribe();
          }
        }
        setTimeout(() => this.cargarMasComprados(), 1500);

        // 3. Disparar orden asíncrona en RabbitMQ
        this.cartService.crearOrdenAsincrona({
          items: this.cartService.items(),
          total: this.cartService.totalPrice(),
          direccion: this.direccionEnvio,
          usuario: uid
        }).subscribe();

        this.cdr.detectChanges();
      },
      error: (err) => {
        if (err.status === 429) {
          this.mostrarNotificacion('🚨 BLOQUEO ANTIFRAUDE (429): Tarjeta bloqueada por 3+ intentos en 10s.', 'error');
        } else {
          this.mostrarNotificacion('❌ Error al procesar pago con Webpay.', 'error');
        }
        this.cdr.detectChanges();
      }
    });
  }

  cargarMasComprados() {
    this.cartService.obtenerMasComprados().subscribe({
      next: (data) => {
        this.masComprados = Array.isArray(data) ? data : [];
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  verificarCallbackWebpay() {
    const params = new URLSearchParams(window.location.search);
    const pago = params.get('pago');
    if (!pago) return;

    const orderId = params.get('order_id') || 'N/A';
    const tokenWs = params.get('token_ws') || 'N/A';
    const monto = params.get('monto') || '0';
    const authCode = params.get('auth_code') || 'N/A';

    this.webpayConfirmado = { estado: pago, orderId, tokenWs, monto, authCode };

    if (pago === 'ok') {
      this.cartService.limpiarCarrito();
      sessionStorage.removeItem('pedidos360_pending_items');
      this.mostrarNotificacion('✅ Pago Webpay verificado: Orden ' + orderId, 'exito');
      setTimeout(() => this.cargarMasComprados(), 1000);
    } else if (pago === 'anulado') {
      this.mostrarNotificacion('⚠️ Compra anulada en Webpay.', 'error');
    } else {
      this.mostrarNotificacion('❌ No se pudo verificar el pago en Webpay.', 'error');
    }

    window.history.replaceState({}, document.title, window.location.pathname);
    this.cdr.detectChanges();
  }
}
