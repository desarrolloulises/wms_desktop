import {
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { ConsultaReciboService } from './services/consulta-recibo.service';
import { Recibo } from './interfaces/consulta-recibo.interface';

import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { ToastComponent } from '../../../shared/components/toast/toast.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';

type ToastTipo = 'success' | 'error';

interface ColumnaRecibo {
  campo: keyof Recibo;
  etiqueta: string;
  tipo: 'text' | 'number' | 'date';
}

const COLUMNAS_RECIBO: ReadonlyArray<ColumnaRecibo> = [
  { campo: 'asn', etiqueta: 'ASN', tipo: 'text' },
  { campo: 'estatus', etiqueta: 'Estatus', tipo: 'text' },
  { campo: 'proveedor', etiqueta: 'Proveedor', tipo: 'text' },
  { campo: 'fechaRecibo', etiqueta: 'Fecha Recibo', tipo: 'date' },
  { campo: 'ordenes', etiqueta: 'Órdenes', tipo: 'number' },
  { campo: 'cajasPorRecibir', etiqueta: 'Cajas x Recibir', tipo: 'number' },
  { campo: 'cajasPrimerConteo', etiqueta: 'Cajas 1er', tipo: 'number' },
  { campo: 'cajasSegundoConteo', etiqueta: 'Cajas 2do', tipo: 'number' },
  { campo: 'diferenciaPrimerVsSegundo', etiqueta: 'Dif. 1er vs 2do', tipo: 'number' }
];

@Component({
  selector: 'app-consulta-recibo',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LoadingSpinnerComponent,
    ToastComponent,
    ButtonComponent,
    ModalComponent
  ],
  templateUrl: './consulta-recibo.component.html',
  styleUrls: ['./consulta-recibo.component.css']
})
export class ConsultaReciboComponent implements OnInit {

  private reciboService = inject(ConsultaReciboService);

  @ViewChild('asnInputRef')
  private asnInputRef?: ElementRef<HTMLInputElement>;

  // ── Spinner / Toast ─────────────────────────────────────────────
  cargando = signal(false);
  procesando = signal(false);
  toastVisible = signal(false);
  toastTipo = signal<ToastTipo>('success');
  toastTitulo = signal('');
  toastMensaje = signal('');

  // ── Filtros / consulta ──────────────────────────────────────────
  readonly columnas = COLUMNAS_RECIBO;
  fechaInput = signal('');
  fechaConsultada = signal('');
  consultado = signal(false);
  filas = signal<Recibo[]>([]);
  fechaConsultaTexto = computed(() => this.formatearFecha(this.fechaConsultada()));

  // ── Selección de ASN ────────────────────────────────────────────
  asnInput = signal('');
  asnSeleccionado = signal<Recibo | null>(null);
  modalVisible = signal(false);

  ngOnInit(): void {
    this.fechaInput.set(this.hoyISO());
  }

  // ── Consulta ────────────────────────────────────────────────────
  consultar(): void {
    const fecha = this.fechaInput();

    if (!fecha) {
      this.mostrarToast('error', 'Fecha requerida', 'Selecciona una fecha de recibo para consultar');
      return;
    }

    this.consultarFecha(fecha, false);
  }

  limpiarFormulario(): void {
    this.fechaInput.set('');
    this.fechaConsultada.set('');
    this.consultado.set(false);
    this.filas.set([]);
    this.limpiarSeleccion();
  }

  private consultarFecha(fechaISO: string, esRecarga: boolean): void {
    this.cargando.set(true);
    this.limpiarSeleccion();

    this.reciboService.consultarRecibos({
      fecha: this.formatearFechaEnvio(fechaISO)
    }).subscribe({
      next: res => {
        this.cargando.set(false);

        if (!res.success || !res.data) {
          if (!esRecarga) {
            this.fechaConsultada.set(fechaISO);
            this.consultado.set(true);
            this.filas.set([]);
          }
          this.mostrarToast('error', 'Consulta', res.error || 'No se pudo consultar');
          return;
        }

        this.fechaConsultada.set(fechaISO);
        this.consultado.set(true);
        this.filas.set(res.data);

        if (!esRecarga && res.data.length === 0) {
          this.mostrarToast('error', 'Sin registros', 'No hay recibos para la fecha seleccionada');
        }

        this.enfocarAsn();
      },
      error: () => {
        this.cargando.set(false);

        if (!esRecarga) {
          this.fechaConsultada.set(fechaISO);
          this.consultado.set(true);
          this.filas.set([]);
        }

        this.mostrarToast('error', 'Consulta', 'Error de comunicación con el servidor');
      }
    });
  }

  // ── Selección de ASN ────────────────────────────────────────────
  onAsnChange(valor: string): void {
    this.asnInput.set(valor);

    const texto = (valor || '').trim();
    if (!texto) {
      this.asnSeleccionado.set(null);
      return;
    }

    const encontrado = this.filas().find(fila => String(fila.asn) === texto);
    this.asnSeleccionado.set(encontrado ?? null);

    if (encontrado) {
      this.abrirModal();
    }
  }

  buscarAsn(): void {
    const texto = this.asnInput().trim();

    if (!texto) {
      this.asnSeleccionado.set(null);
      this.mostrarToast('error', 'ASN requerido', 'Escanea o escribe un ASN para consultarlo');
      this.enfocarAsn();
      return;
    }

    const encontrado = this.filas().find(fila => String(fila.asn) === texto);

    if (!encontrado) {
      this.asnSeleccionado.set(null);
      this.mostrarToast(
        'error',
        'ASN no encontrado',
        `El ASN ${texto} no existe para la fecha consultada`
      );
      return;
    }

    this.asnSeleccionado.set(encontrado);
    this.abrirModal();
  }

  seleccionarFila(fila: Recibo): void {
    this.asnInput.set(String(fila.asn));
    this.asnSeleccionado.set(fila);
    this.abrirModal();
  }

  cerrarModal(): void {
    this.modalVisible.set(false);
  }

  private abrirModal(): void {
    this.modalVisible.set(true);
  }

  private limpiarSeleccion(): void {
    this.asnInput.set('');
    this.asnSeleccionado.set(null);
    this.modalVisible.set(false);
  }

  // ── Acciones del escaneo ────────────────────────────────────────
  borrarEscaneo(): void {
    const recibo = this.asnSeleccionado();
    const fecha = this.fechaConsultada();

    if (!recibo || !fecha || this.procesando()) return;

    this.procesando.set(true);

    this.reciboService.eliminarRecibo({
      asn: recibo.asn,
      fecha: this.formatearFechaEnvio(fecha)
    }).subscribe({
      next: res => {
        this.procesando.set(false);

        if (!res.success) {
          this.mostrarToast('error', 'Borrar escaneo', res.error || 'No se pudo borrar el escaneo');
          return;
        }

        this.filas.update(filas => filas.filter(fila => fila.asn !== recibo.asn));
        this.limpiarSeleccion();
        this.mostrarToast(
          'success',
          'Escaneo borrado',
          `El ASN ${recibo.asn} se eliminó correctamente`
        );
        this.enfocarAsn();
      },
      error: () => {
        this.procesando.set(false);
        this.mostrarToast('error', 'Borrar escaneo', 'Error de comunicación con el servidor');
      }
    });
  }

  cerrarEscaneo(): void {
    const recibo = this.asnSeleccionado();
    const fecha = this.fechaConsultada();

    if (!recibo || !fecha || this.procesando()) return;

    this.procesando.set(true);

    this.reciboService.cerrarEscaneo({
      asn: recibo.asn,
      fecha: this.formatearFechaEnvio(fecha)
    }).subscribe({
      next: res => {
        this.procesando.set(false);

        if (!res.success) {
          this.mostrarToast('error', 'Cerrar escaneo', res.error || 'No se pudo cerrar el escaneo');
          return;
        }

        this.mostrarToast(
          'success',
          'Escaneo cerrado',
          `El ASN ${recibo.asn} se cerró correctamente`
        );
        this.consultarFecha(fecha, true);
      },
      error: () => {
        this.procesando.set(false);
        this.mostrarToast('error', 'Cerrar escaneo', 'Error de comunicación con el servidor');
      }
    });
  }

  // ── Utilidades de presentación ──────────────────────────────────
  valorCelda(fila: Recibo, columna: ColumnaRecibo): string {
    const valor = fila[columna.campo];
    if (valor == null || valor === '') return '';

    if (columna.tipo === 'date') {
      return this.formatearFecha(String(valor));
    }

    return String(valor);
  }

  // ── Internos ────────────────────────────────────────────────────
  private enfocarAsn(): void {
    setTimeout(() => this.asnInputRef?.nativeElement.focus(), 0);
  }

  /** input date (yyyy-MM-dd) → dd-MM-yyyy. */
  private formatearFechaEnvio(fechaISO: string): string {
    const [yyyy, mm, dd] = fechaISO.split('-');
    return `${dd}-${mm}-${yyyy}`;
  }

  private formatearFecha(valor: string): string {
    if (!valor) return '';

    const fecha = new Date(`${valor}T00:00:00`);
    if (isNaN(fecha.getTime())) return valor;

    const dd = String(fecha.getDate()).padStart(2, '0');
    const mm = String(fecha.getMonth() + 1).padStart(2, '0');
    const yyyy = fecha.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  private hoyISO(): string {
    const hoy = new Date();
    const dd = String(hoy.getDate()).padStart(2, '0');
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    return `${hoy.getFullYear()}-${mm}-${dd}`;
  }

  private mostrarToast(tipo: ToastTipo, titulo: string, mensaje: string): void {
    this.toastTipo.set(tipo);
    this.toastTitulo.set(titulo);
    this.toastMensaje.set(mensaje);
    this.toastVisible.set(true);
  }
}
