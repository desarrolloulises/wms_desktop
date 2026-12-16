import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { VentaProductoService } from './services/venta-producto.service';
import {
  ProductoApi,
  ProductoVenta
} from './interfaces/venta-producto.interface';
import { DatosService } from '../../../service/servicio.service';

import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { ToastComponent } from '../../../shared/components/toast/toast.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';

type ToastTipo = 'success' | 'error';

@Component({
  selector: 'app-venta-producto',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LoadingSpinnerComponent,
    ToastComponent,
    ButtonComponent,
    ConfirmDialogComponent
  ],
  templateUrl: './venta-producto.component.html',
  styleUrls: ['./venta-producto.component.css']
})
export class VentaProductoComponent implements OnInit {

  private ventaService = inject(VentaProductoService);
  private datosService = inject(DatosService);

  @ViewChild('skuInputRef')
  private skuInputRef?: ElementRef<HTMLInputElement>;

  // ── Spinner / Toast ─────────────────────────────────────────────
  cargandoProducto = signal(false);
  cerrandoVenta = signal(false);
  toastVisible = signal(false);
  toastTipo = signal<ToastTipo>('success');
  toastTitulo = signal('');
  toastMensaje = signal('');

  // ── Captura ─────────────────────────────────────────────────────
  skuInput = signal('');
  numeroEmpleadoInput = signal('');
  productos = signal<ProductoVenta[]>([]);
  ultimoProducto = signal<{ sku: number; descripcion: string } | null>(null);

  // ── Confirmación ────────────────────────────────────────────────
  confirmacionVisible = signal(false);

  // ── Totales ─────────────────────────────────────────────────────
  cantidadTotal = computed(() =>
    this.productos().reduce(
      (total, producto) => total + (Number(producto.cantidad) || 0),
      0
    )
  );

  totalVenta = computed(() =>
    this.productos().reduce(
      (total, producto) => total + this.importe(producto),
      0
    )
  );

  textoCarga = computed(() =>
    this.cerrandoVenta() ? 'Cerrando venta...' : 'Consultando producto...'
  );

  confirmacionMensaje = computed(() => {
    const piezas = this.cantidadTotal();
    const total = this.formatearMoneda(this.totalVenta());
    const empleado = this.numeroEmpleadoInput().trim();
    const empleadoTexto = empleado ? ` Empleado: ${empleado}.` : '';

    return `¿Cerrar la venta con ${piezas} pieza(s) por ${total}?${empleadoTexto}`;
  });

  private readonly formatoMoneda = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  ngOnInit(): void {
    this.enfocarSku();
  }

  @HostListener('window:keydown', ['$event'])
  onWindowKeydown(event: KeyboardEvent): void {
    if (event.key === 'F2') {
      event.preventDefault();

      if (!this.confirmacionVisible()) {
        this.enfocarSku();
      }
      return;
    }

    if (event.key === 'Enter' && this.confirmacionVisible()) {
      event.preventDefault();

      if (!this.cerrandoVenta()) {
        this.confirmarCierre();
      }
    }
  }

  // ── Captura de productos ────────────────────────────────────────
  enviarSku(): void {
    if (
      this.cargandoProducto() ||
      this.cerrandoVenta() ||
      this.confirmacionVisible()
    ) {
      return;
    }

    const skuTexto = this.skuInput().trim();

    if (!skuTexto) {
      this.mostrarToast(
        'error',
        'SKU requerido',
        'Escanea o escribe un SKU para agregarlo'
      );
      this.enfocarSku();
      return;
    }

    if (!/^\d+$/.test(skuTexto)) {
      this.mostrarToast(
        'error',
        'SKU inválido',
        'El SKU debe ser un número entero'
      );
      this.enfocarSku();
      return;
    }

    const sku = Number(skuTexto);

    if (!Number.isSafeInteger(sku) || sku <= 0) {
      this.mostrarToast(
        'error',
        'SKU inválido',
        'El SKU debe ser un número entero válido'
      );
      this.enfocarSku();
      return;
    }

    this.cargandoProducto.set(true);

    this.ventaService.obtenerProducto({ sku }).subscribe({
      next: res => {
        this.cargandoProducto.set(false);

        if (!this.esExito(res) || !res.data) {
          this.mostrarToast(
            'error',
            'Producto no válido',
            res.error || 'SKU/UPC No Válido'
          );
          this.enfocarSku();
          return;
        }

        const skuProducto = Number(res.data.sku);

        if (!Number.isSafeInteger(skuProducto) || skuProducto <= 0) {
          this.mostrarToast(
            'error',
            'Producto no válido',
            'El servidor no devolvió un SKU válido'
          );
          this.enfocarSku();
          return;
        }

        this.agregarProducto(res.data, skuProducto);
        this.ultimoProducto.set({
          sku: skuProducto,
          descripcion: res.data.descripcion ?? ''
        });
        this.skuInput.set('');
        this.enfocarSku();
      },
      error: () => {
        this.cargandoProducto.set(false);
        this.mostrarToast(
          'error',
          'Consulta de producto',
          'Error de comunicación con el servidor'
        );
        this.enfocarSku();
      }
    });
  }

  onSkuChange(valor: string): void {
    this.skuInput.set(String(valor ?? '').replace(/\D/g, ''));
  }

  onNumeroEmpleadoChange(valor: string): void {
    this.numeroEmpleadoInput.set(
      String(valor ?? '').replace(/\D/g, '').slice(0, 20)
    );
  }

  cambiarCantidad(id: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const cantidad = Math.max(1, Math.floor(Number(input.value) || 1));

    input.value = String(cantidad);

    this.productos.update(lista =>
      lista.map(producto =>
        producto.id === id ? { ...producto, cantidad } : producto
      )
    );
  }

  quitarProducto(id: number): void {
    if (this.cerrandoVenta()) return;

    const restantes = this.productos()
      .filter(producto => producto.id !== id)
      .map((producto, index) => ({ ...producto, id: index + 1 }));

    this.productos.set(restantes);
    this.enfocarSku();
  }

  limpiarTodo(): void {
    if (this.cargandoProducto() || this.cerrandoVenta()) return;

    this.resetFormulario();
    this.enfocarSku();
  }

  // ── Cierre de venta ─────────────────────────────────────────────
  solicitarFinalizar(): void {
    if (this.cerrandoVenta() || this.confirmacionVisible()) return;

    if (this.productos().length === 0) {
      this.mostrarToast(
        'error',
        'Venta vacía',
        'Agrega al menos un producto antes de finalizar'
      );
      return;
    }

    const empleado = this.numeroEmpleadoInput().trim();

    if (empleado && !/^\d+$/.test(empleado)) {
      this.mostrarToast(
        'error',
        'No. empleado inválido',
        'El número de empleado debe contener solo dígitos'
      );
      return;
    }

    this.confirmacionVisible.set(true);
  }

  cancelarCierre(): void {
    if (this.cerrandoVenta()) return;

    this.confirmacionVisible.set(false);
  }

  confirmarCierre(): void {
    if (this.cerrandoVenta() || !this.confirmacionVisible()) return;

    const usuario = this.datosService.usuarioSignal();

    if (!usuario) {
      this.confirmacionVisible.set(false);
      this.mostrarToast(
        'error',
        'Sesión',
        'No se encontró el usuario en sesión'
      );
      return;
    }

    const productos = this.productos();

    if (productos.length === 0) {
      this.confirmacionVisible.set(false);
      this.mostrarToast(
        'error',
        'Venta vacía',
        'Agrega al menos un producto antes de finalizar'
      );
      return;
    }

    const empleado = this.numeroEmpleadoInput().trim();
    const numeroEmpleado = empleado ? Number(empleado) : null;

    this.cerrandoVenta.set(true);

    this.ventaService.obtenerFolioVenta().subscribe({
      next: folioRes => {
        if (!this.esExito(folioRes) || !folioRes.data) {
          this.cerrandoVenta.set(false);
          this.mostrarToast(
            'error',
            'Folio de venta',
            folioRes.error || 'No se pudo obtener el folio de venta'
          );
          return;
        }

        const folioVenta = Number(folioRes.data.folioVenta);

        if (!Number.isFinite(folioVenta) || folioVenta <= 0) {
          this.cerrandoVenta.set(false);
          this.mostrarToast(
            'error',
            'Folio de venta',
            'El servidor no devolvió un folio válido'
          );
          return;
        }

        this.ventaService
          .cerrarVenta({
            folioVenta,
            numeroEmpleado,
            usuario,
            productos: productos.map(producto => ({
              id: producto.id,
              sku: producto.sku,
              precioVenta: Number(producto.precioVenta) || 0,
              cantidad: producto.cantidad
            }))
          })
          .subscribe({
            next: res => {
              this.cerrandoVenta.set(false);

              if (!this.esExito(res) || !res.data?.ventaCerrada) {
                this.mostrarToast(
                  'error',
                  'Cerrar venta',
                  res.error || 'No se pudo cerrar la venta'
                );
                return;
              }

              this.resetFormulario();
              this.enfocarSku();
              // this.mostrarToast(
              //   'success',
              //   'Venta cerrada',
              //   `Folio ${folioVenta} generado correctamente`
              // );
            },
            error: () => {
              this.cerrandoVenta.set(false);
              this.mostrarToast(
                'error',
                'Cerrar venta',
                'Error de comunicación con el servidor'
              );
            }
          });
      },
      error: () => {
        this.cerrandoVenta.set(false);
        this.mostrarToast(
          'error',
          'Folio de venta',
          'Error de comunicación con el servidor'
        );
      }
    });
  }

  // ── Utilidades de presentación ──────────────────────────────────
  importe(producto: ProductoVenta): number {
    return (
      (Number(producto.precioVenta) || 0) *
      (Number(producto.cantidad) || 0)
    );
  }

  formatearMoneda(valor: number): string {
    return this.formatoMoneda.format(Number(valor) || 0);
  }

  // ── Internos ────────────────────────────────────────────────────
  private resetFormulario(): void {
    this.skuInput.set('');
    this.numeroEmpleadoInput.set('');
    this.productos.set([]);
    this.ultimoProducto.set(null);
    this.confirmacionVisible.set(false);
    this.toastVisible.set(false);
  }

  private agregarProducto(data: ProductoApi, sku: number): void {
    const existente = this.productos().find(
      producto => producto.sku === sku
    );

    if (existente) {
      this.productos.update(lista =>
        lista.map(producto =>
          producto.id === existente.id
            ? {
                ...producto,
                descripcion: data.descripcion ?? producto.descripcion,
                precioVenta:
                  Number(data.precioVenta) || producto.precioVenta,
                estilo: data.estilo ?? producto.estilo,
                color: data.color ?? producto.color,
                tamanio: data.tamanio ?? producto.tamanio,
                cantidad: producto.cantidad + 1
              }
            : producto
        )
      );
      return;
    }

    const nuevo: ProductoVenta = {
      id: this.productos().length + 1,
      sku,
      descripcion: data.descripcion ?? '',
      precioVenta: Number(data.precioVenta) || 0,
      estilo: data.estilo ?? '',
      color: data.color ?? '',
      tamanio: data.tamanio ?? '',
      cantidad: 1
    };

    this.productos.update(lista => [...lista, nuevo]);
  }

  private esExito(res: { success: boolean; code: string }): boolean {
    // Algunos endpoints devuelven success=false pero code="OK" con data válida.
    return res.success || res.code === 'OK';
  }

  private enfocarSku(): void {
    setTimeout(() => {
      const input = this.skuInputRef?.nativeElement;
      if (!input) return;

      input.focus();
      input.select();
    }, 0);
  }

  private mostrarToast(
    tipo: ToastTipo,
    titulo: string,
    mensaje: string
  ): void {
    this.toastTipo.set(tipo);
    this.toastTitulo.set(titulo);
    this.toastMensaje.set(mensaje);
    this.toastVisible.set(true);
  }
}
