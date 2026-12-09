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
import * as XLSX from 'xlsx';

import { ConsultaReciboService } from './services/consulta-recibo.service';
import {
  ColumnaDinamica,
  FilaDinamica
} from './interfaces/consulta-recibo.interface';
import { DatosService } from '../../../service/servicio.service';

import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { ToastComponent } from '../../../shared/components/toast/toast.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import {
  ISelectOption,
  SelectComponent
} from '../../../shared/components/select/select.component';

type ToastTipo = 'success' | 'error';

interface DetalleAsn {
  asn: number;
  columnas: ColumnaDinamica[];
  fila: FilaDinamica;
}

/** Etiquetas amigables para las columnas conocidas de la API. */
const ETIQUETAS_COLUMNAS: Readonly<Record<string, string>> = {
  // Tabla de recibos
  NumeroControl: 'ASN',
  EstatusRecibo: 'Estatus',
  Proveedor: 'Proveedor',
  FechaRecibo: 'Fecha Recibo',
  Ordenes: 'Órdenes',
  Cajasxrecibir: 'Cajas x Recibir',
  Cajas1er: 'Cajas 1er',
  Cajas2do: 'Cajas 2do',
  CajasFaltan: 'Cajas Faltan',

  // Detalle de validación
  lblProveedor: 'Proveedor',
  lblFechaRecibo: 'Fecha Recibo',
  lblOrdenes: 'Órdenes',
  lblCajasxrecibir: 'Cajas x Recibir',
  lblCajas1er: '1er Conteo',
  lblCajas2do: '2do Conteo',
  lblCajas2doerr: 'Dif. 2do conteo',
  lblCajasFaltan: 'Cajas Faltan'
};

@Component({
  selector: 'app-consulta-recibo',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LoadingSpinnerComponent,
    ToastComponent,
    ButtonComponent,
    ModalComponent,
    ConfirmDialogComponent,
    SelectComponent
  ],
  templateUrl: './consulta-recibo.component.html',
  styleUrls: ['./consulta-recibo.component.css']
})
export class ConsultaReciboComponent implements OnInit {

  private reciboService = inject(ConsultaReciboService);
  private datosService = inject(DatosService);

  @ViewChild('asnInputRef')
  private asnInputRef?: ElementRef<HTMLInputElement>;

  @ViewChild('filtroTextoRef')
  private filtroTextoRef?: ElementRef<HTMLInputElement>;

  // ── Spinner / Toast ─────────────────────────────────────────────
  cargando = signal(false);
  validando = signal(false);
  procesando = signal(false);
  exportando = signal(false);
  toastVisible = signal(false);
  toastTipo = signal<ToastTipo>('success');
  toastTitulo = signal('');
  toastMensaje = signal('');

  // ── Filtros / consulta ──────────────────────────────────────────
  fechaInput = signal('');
  fechaConsultada = signal('');
  consultado = signal(false);
  columnas = signal<ColumnaDinamica[]>([]);
  filas = signal<FilaDinamica[]>([]);
  filtroTexto = signal('');
  filtroEstatus = signal('');

  fechaConsultaTexto = computed(() => this.formatearFecha(this.fechaConsultada()));

  estatusOptions = computed<ISelectOption[]>(() => {
    const valores = new Set<string>();

    for (const fila of this.filas()) {
      const estatus = fila['EstatusRecibo'];
      if (estatus != null && String(estatus).trim() !== '') {
        valores.add(String(estatus));
      }
    }

    return [...valores]
      .sort((a, b) => a.localeCompare(b))
      .map(valor => ({ label: valor, value: valor }));
  });

  filasFiltradas = computed(() => {
    const texto = this.filtroTexto().trim().toLowerCase();
    const estatus = this.filtroEstatus();

    return this.filas().filter(fila => {
      const numeroControl = String(fila['NumeroControl'] ?? '').toLowerCase();
      const proveedor = String(fila['Proveedor'] ?? '').toLowerCase();

      const coincideTexto =
        texto === '' ||
        numeroControl.includes(texto) ||
        proveedor.includes(texto);

      const coincideEstatus =
        estatus === '' || String(fila['EstatusRecibo'] ?? '') === estatus;

      return coincideTexto && coincideEstatus;
    });
  });

  // ── Selección de ASN ────────────────────────────────────────────
  asnInput = signal('');
  detalleAsn = signal<DetalleAsn | null>(null);
  modalVisible = signal(false);

  estatusDetalle = computed(() => {
    const detalle = this.detalleAsn();

    if (!detalle) return '';

    const fila = this.filas().find(
      item => String(item['NumeroControl'] ?? '') === String(detalle.asn)
    );

    return fila ? String(fila['EstatusRecibo'] ?? '') : '';
  });

  // ── Confirmación de acciones ────────────────────────────────────
  confirmacionVisible = signal(false);
  accionPendiente = signal<'borrar' | 'cerrar' | null>(null);

  confirmacionTitulo = computed(() => {
    switch (this.accionPendiente()) {
      case 'borrar':
        return 'Borrar conteo';
      case 'cerrar':
        return 'Cerrar conteo';
      default:
        return 'Confirmar acción';
    }
  });

  confirmacionMensaje = computed(() => {
    const detalle = this.detalleAsn();

    if (!detalle) return '';

    if (this.accionPendiente() === 'borrar') {
      return (
        `¿Seguro que deseas borrar el conteo del ASN ${detalle.asn}? ` +
        'Se eliminarán los conteos de cajas registrados.'
      );
    }

    if (this.accionPendiente() === 'cerrar') {
      return (
        `¿Seguro que deseas cerrar el conteo del ASN ${detalle.asn}? ` +
        'Se finalizará el conteo de cajas de este recibo.'
      );
    }

    return '';
  });

  confirmacionLabel = computed(() =>
    this.accionPendiente() === 'borrar' ? 'Sí, borrar' : 'Sí, cerrar'
  );

  confirmacionTipo = computed<'primary' | 'error'>(() =>
    this.accionPendiente() === 'borrar' ? 'error' : 'primary'
  );

  /**
   * Selección de fila deshabilitada por defecto.
   * Cambia este valor a `true` si quieres permitir seleccionar el ASN
   * haciendo clic directamente sobre la tabla.
   */
  readonly permitirSeleccionFila = true;

  ngOnInit(): void {
    this.fechaInput.set(this.hoyISO());
  }

  // ── Atajos de teclado ───────────────────────────────────────────
  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'F2') {
      this.manejarF2(event);
      return;
    }

    if (
      event.key !== 'Enter' ||
      event.repeat ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    ) {
      return;
    }

    this.manejarEnter(event);
  }

  private manejarF2(event: KeyboardEvent): void {
    if (
      !this.consultado() ||
      this.cargando() ||
      this.modalVisible() ||
      this.confirmacionVisible()
    ) {
      return;
    }

    event.preventDefault();
    this.enfocarFiltro();
  }

  private manejarEnter(event: KeyboardEvent): void {
    const objetivo =
      event.target instanceof HTMLElement ? event.target : null;

    if (this.confirmacionVisible()) {
      // Si el foco está en un botón del diálogo, Enter activa ese botón.
      if (objetivo?.closest('app-confirm-dialog button')) return;

      event.preventDefault();
      this.confirmarAccion();
      return;
    }

    if (this.modalVisible() && this.detalleAsn()) {
      // Si el foco está dentro del detalle, respeta el botón enfocado.
      if (objetivo?.closest('.modal-card')) return;

      event.preventDefault();
      this.solicitarCerrar();
      return;
    }

    if (document.activeElement?.id === 'asnInput') {
      event.preventDefault();
      this.buscarAsn();
    }
  }

  private enfocarFiltro(): void {
    setTimeout(() => {
      const input = this.filtroTextoRef?.nativeElement;
      if (!input) return;

      input.focus();
      input.select();
    }, 0);
  }

  // ── Consulta ────────────────────────────────────────────────────
  consultar(): void {
    if (this.cargando() || this.validando()) return;

    const fecha = this.fechaInput();

    if (!fecha) {
      this.mostrarToast(
        'error',
        'Fecha requerida',
        'Selecciona una fecha de recibo para consultar'
      );
      return;
    }

    this.filtroTexto.set('');
    this.filtroEstatus.set('');
    this.consultarFecha(fecha, false);
  }

  limpiarFormulario(): void {
    this.fechaInput.set('');
    this.fechaConsultada.set('');
    this.consultado.set(false);
    this.columnas.set([]);
    this.filas.set([]);
    this.filtroTexto.set('');
    this.filtroEstatus.set('');
    this.limpiarSeleccion();
  }

  private consultarFecha(fechaISO: string, esRecarga: boolean): void {
    const usuario = this.usuarioActual();

    if (!usuario) {
      this.mostrarToast(
        'error',
        'Sesión',
        'No se encontró el usuario en sesión'
      );
      return;
    }

    this.cargando.set(true);
    this.limpiarSeleccion();

    this.reciboService
      .obtenerConteoRecibos({
        fechaConsulta: this.formatearFechaEnvio(fechaISO),
        usuario
      })
      .subscribe({
        next: res => {
          this.cargando.set(false);

          if (!res.success || !res.data) {
            if (!esRecarga) {
              this.fechaConsultada.set(fechaISO);
              this.consultado.set(true);
              this.columnas.set([]);
              this.filas.set([]);
            }

            this.mostrarToast(
              'error',
              'Consulta',
              res.error || 'No se pudo consultar'
            );
            return;
          }

          this.fechaConsultada.set(fechaISO);
          this.consultado.set(true);
          this.columnas.set(this.ordenarColumnas(res.data.columnas));
          this.filas.set(res.data.filas);

          if (
            this.filtroEstatus() !== '' &&
            !this.estatusOptions().some(
              opcion => opcion.value === this.filtroEstatus()
            )
          ) {
            this.filtroEstatus.set('');
          }

          if (!esRecarga && res.data.filas.length === 0) {
            this.mostrarToast(
              'error',
              'Sin registros',
              'No hay recibos para la fecha seleccionada'
            );
          }

          this.enfocarAsn();
        },
        error: () => {
          this.cargando.set(false);

          if (!esRecarga) {
            this.fechaConsultada.set(fechaISO);
            this.consultado.set(true);
            this.columnas.set([]);
            this.filas.set([]);
          }

          this.mostrarToast(
            'error',
            'Consulta',
            'Error de comunicación con el servidor'
          );
        }
      });
  }

  // ── Selección / validación de ASN ───────────────────────────────
  buscarAsn(): void {
    const texto = this.asnInput().trim();

    if (!texto) {
      this.mostrarToast(
        'error',
        'ASN requerido',
        'Escanea o escribe un ASN para consultarlo'
      );
      this.enfocarAsn();
      return;
    }

    if (!/^\d+$/.test(texto)) {
      this.mostrarToast(
        'error',
        'ASN inválido',
        'El ASN debe contener solamente números'
      );
      this.enfocarAsn();
      return;
    }

    if (!this.consultado()) {
      this.mostrarToast(
        'error',
        'Consulta requerida',
        'Primero consulta una fecha para validar el ASN'
      );
      return;
    }

    const usuario = this.usuarioActual();

    if (!usuario) {
      this.mostrarToast(
        'error',
        'Sesión',
        'No se encontró el usuario en sesión'
      );
      return;
    }

    if (this.validando()) return;

    this.validando.set(true);

    this.reciboService
      .validarReciboConteo({ asn: Number(texto), usuario })
      .subscribe({
        next: res => {
          this.validando.set(false);

          if (!res.success || !res.data || res.data.filas.length === 0) {
            this.detalleAsn.set(null);
            this.modalVisible.set(false);
            this.mostrarToast(
              'error',
              'Validación',
              res.error || 'ASN sin proceso de recibo o ya recibida'
            );
            this.enfocarAsn();
            return;
          }

          this.detalleAsn.set({
            asn: Number(texto),
            columnas: res.data.columnas,
            fila: res.data.filas[0]
          });
          this.modalVisible.set(true);
        },
        error: () => {
          this.validando.set(false);
          this.mostrarToast(
            'error',
            'Validación',
            'Error de comunicación con el servidor'
          );
        }
      });
  }

  seleccionarFila(fila: FilaDinamica): void {
    if (!this.permitirSeleccionFila) return;

    const asn = fila['NumeroControl'];

    if (asn == null || String(asn).trim() === '') return;

    this.asnInput.set(String(asn));
    this.buscarAsn();
  }

  esFilaSeleccionada(fila: FilaDinamica): boolean {
    if (!this.permitirSeleccionFila) return false;

    const asn = String(fila['NumeroControl'] ?? '').trim();

    return asn !== '' && asn === this.asnInput().trim();
  }

  cerrarModal(): void {
    this.modalVisible.set(false);
    this.enfocarAsn();
  }

  // ── Confirmación de borrar / cerrar ─────────────────────────────
  solicitarBorrar(): void {
    if (!this.detalleAsn() || this.procesando()) return;

    this.accionPendiente.set('borrar');
    this.confirmacionVisible.set(true);
  }

  solicitarCerrar(): void {
    if (!this.detalleAsn() || this.procesando()) return;

    this.accionPendiente.set('cerrar');
    this.confirmacionVisible.set(true);
  }

  confirmarAccion(): void {
    const accion = this.accionPendiente();

    if (!accion || this.procesando()) return;

    if (accion === 'borrar') {
      this.borrarEscaneo();
    } else {
      this.cerrarEscaneo();
    }
  }

  cancelarConfirmacion(): void {
    if (this.procesando()) return;

    this.cerrarConfirmacion();
  }

  private cerrarConfirmacion(): void {
    this.confirmacionVisible.set(false);
    this.accionPendiente.set(null);
  }

  private limpiarSeleccion(): void {
    this.asnInput.set('');
    this.detalleAsn.set(null);
    this.modalVisible.set(false);
    this.cerrarConfirmacion();
  }

  // ── Acciones del conteo ─────────────────────────────────────────
  borrarEscaneo(): void {
    const detalle = this.detalleAsn();

    if (!detalle || this.procesando()) return;

    const usuario = this.usuarioActual();

    if (!usuario) {
      this.cerrarConfirmacion();
      this.mostrarToast(
        'error',
        'Sesión',
        'No se encontró el usuario en sesión'
      );
      return;
    }

    this.procesando.set(true);

    this.reciboService
      .borrarConteo({ asn: detalle.asn, usuario })
      .subscribe({
        next: res => {
          this.procesando.set(false);
          this.cerrarConfirmacion();

          if (!this.esExito(res) || !res.data?.esBorrado) {
            this.mostrarToast(
              'error',
              'Borrar conteo',
              res.error || 'No se pudo borrar el conteo'
            );
            return;
          }

          this.mostrarToast(
            'success',
            'Conteo borrado',
            `El conteo del ASN ${detalle.asn} se ha borrado`,
          );
          this.recargarFechaConsultada();
        },
        error: () => {
          this.procesando.set(false);
          this.cerrarConfirmacion();
          this.mostrarToast(
            'error',
            'Borrar conteo',
            'Error de comunicación con el servidor'
          );
        }
      });
  }

  cerrarEscaneo(): void {
    const detalle = this.detalleAsn();

    if (!detalle || this.procesando()) return;

    const usuario = this.usuarioActual();

    if (!usuario) {
      this.cerrarConfirmacion();
      this.mostrarToast(
        'error',
        'Sesión',
        'No se encontró el usuario en sesión'
      );
      return;
    }

    this.procesando.set(true);

    this.reciboService
      .cerrarConteo({ asn: detalle.asn, usuario })
      .subscribe({
        next: res => {
          this.procesando.set(false);
          this.cerrarConfirmacion();

          if (!this.esExito(res) || !res.data?.esCerrado) {
            this.mostrarToast(
              'error',
              'Cerrar conteo',
              res.error || 'No se pudo cerrar el conteo'
            );
            return;
          }

          this.mostrarToast(
            'success',
            'Conteo cerrado',
            `El ASN ${detalle.asn} cerrado`
          );
          this.recargarFechaConsultada();
        },
        error: () => {
          this.procesando.set(false);
          this.cerrarConfirmacion();
          this.mostrarToast(
            'error',
            'Cerrar conteo',
            'Error de comunicación con el servidor'
          );
        }
      });
  }

  private recargarFechaConsultada(): void {
    const fecha = this.fechaConsultada();

    this.modalVisible.set(false);
    this.detalleAsn.set(null);

    if (fecha) {
      this.consultarFecha(fecha, true);
    } else {
      this.enfocarAsn();
    }
  }

  // ── Exportación ─────────────────────────────────────────────────
  exportarExcel(): void {
    const filas = this.filasFiltradas();

    if (filas.length === 0 || this.exportando()) return;

    this.exportando.set(true);

    try {
      const cols = this.columnas();

      const data = filas.map(fila => {
        const obj: Record<string, string | number> = {};

        cols.forEach(col => {
          obj[this.etiquetaColumna(col)] = this.valorExportacion(fila, col);
        });

        return obj;
      });

      const ws = XLSX.utils.json_to_sheet(data);

      ws['!cols'] = cols.map(col => ({
        wch: this.anchoColumna(col)
      }));

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Consulta de recibos');

      const fecha = this.fechaConsultada() || this.hoyISO();
      XLSX.writeFile(wb, `consulta_recibos_${fecha}.xlsx`);

      // this.mostrarToast(
      //   'success',
      //   'Exportación',
      //   'El archivo Excel se generó correctamente'
      // );
    } catch {
      this.mostrarToast(
        'error',
        'Exportación',
        'No se pudo generar el archivo Excel'
      );
    } finally {
      this.exportando.set(false);
    }
  }

  // ── Utilidades de presentación ──────────────────────────────────
  etiquetaColumna(columna: ColumnaDinamica): string {
    return (
      columna.etiqueta ||
      ETIQUETAS_COLUMNAS[columna.nombre] ||
      this.humanizar(columna.nombre)
    );
  }

  tipoDato(columna: ColumnaDinamica): 'text' | 'number' | 'date' {
    if (this.esTipoFecha(columna.tipo)) return 'date';
    if (this.esTipoNumerico(columna.tipo)) return 'number';
    return 'text';
  }

  valorCelda(fila: FilaDinamica, columna: ColumnaDinamica): string {
    const valor = fila[columna.nombre];

    if (valor == null || valor === '') return '';

    if (this.esTipoFecha(columna.tipo)) {
      return this.formatearFecha(valor);
    }

    return String(valor);
  }

  valorDetalle(detalle: DetalleAsn, columna: ColumnaDinamica): string {
    return this.valorCelda(detalle.fila, columna);
  }

  esCampoDiferencia(columna: ColumnaDinamica): boolean {
    return (
      columna.nombre === 'lblCajas2doerr' ||
      columna.nombre === 'lblCajasFaltan' ||
      columna.nombre === 'CajasFaltan'
    );
  }

  tieneDiferencia(detalle: DetalleAsn, columna: ColumnaDinamica): boolean {
    const valor = Number(detalle.fila[columna.nombre]);
    return !isNaN(valor) && valor !== 0;
  }

  // ── Internos ────────────────────────────────────────────────────
  /**
   * Garantiza que ASN, Estatus y Proveedor ocupen las primeras posiciones,
   * conservando el orden del resto de columnas que entrega la API.
   */
  private ordenarColumnas(columnas: ColumnaDinamica[]): ColumnaDinamica[] {
    const prioritarias = ['NumeroControl', 'EstatusRecibo', 'Proveedor'];

    const primera = prioritarias
      .map(nombre => columnas.find(col => col.nombre === nombre))
      .filter((col): col is ColumnaDinamica => col != null);

    const resto = columnas.filter(
      col => !prioritarias.includes(col.nombre)
    );

    return [...primera, ...resto];
  }

  private usuarioActual(): string {
    return this.datosService.usuarioSignal();
  }

  private valorExportacion(
    fila: FilaDinamica,
    columna: ColumnaDinamica
  ): string | number {
    const valor = fila[columna.nombre];

    if (valor == null || valor === '') return '';

    if (this.esTipoNumerico(columna.tipo)) {
      const numero = Number(valor);
      return isNaN(numero) ? String(valor) : numero;
    }

    return this.valorCelda(fila, columna);
  }

  private anchoColumna(columna: ColumnaDinamica): number {
    const etiqueta = this.etiquetaColumna(columna);

    if (this.esTipoFecha(columna.tipo)) return 14;
    if (this.esTipoNumerico(columna.tipo)) return 16;

    return Math.min(32, Math.max(14, etiqueta.length + 4));
  }

  private esTipoFecha(tipo: string): boolean {
    return tipo === 'DateTime' || tipo === 'Date';
  }

  private esTipoNumerico(tipo: string): boolean {
    return [
      'Int16',
      'Int32',
      'Int64',
      'Decimal',
      'Double',
      'Single',
      'Number'
    ].includes(tipo);
  }

  private humanizar(nombre: string): string {
    return nombre
      .replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .trim();
  }

  /**
   * El endpoint de ejemplo recibe la fecha como dd-MM-yyyy.
   * El input date entrega yyyy-MM-dd.
   */
  private formatearFechaEnvio(fechaISO: string): string {
    const [yyyy, mm, dd] = fechaISO.split('-');
    return `${dd}-${mm}-${yyyy}`;
  }

  private formatearFecha(valor: unknown): string {
    if (valor == null || valor === '') return '';

    const texto = String(valor);

    // Fechas ISO con o sin hora: yyyy-MM-dd[THH:mm:ss]
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
    if (iso) {
      return `${iso[3]}/${iso[2]}/${iso[1]}`;
    }

    const fecha = valor instanceof Date ? valor : new Date(texto);
    if (isNaN(fecha.getTime())) return texto;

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

  private esExito(res: { success: boolean; code: string }): boolean {
    // Algunos endpoints devuelven success=false pero code="OK" con data válida.
    return res.success || res.code === 'OK';
  }

  private enfocarAsn(): void {
    setTimeout(() => {
      const input = this.asnInputRef?.nativeElement;
      if (!input) return;

      input.focus();
      input.select();
    }, 0);
  }

  private mostrarToast(tipo: ToastTipo, titulo: string, mensaje: string): void {
    this.toastTipo.set(tipo);
    this.toastTitulo.set(titulo);
    this.toastMensaje.set(mensaje);
    this.toastVisible.set(true);
  }
}
