import { Injectable } from '@angular/core';
import { Observable, delay, map, of } from 'rxjs';

import {
  AccionReciboRequest,
  AccionReciboResponse,
  ConsultaReciboRequest,
  ConsultaReciboResponse,
  Recibo
} from '../interfaces/consulta-recibo.interface';

type PlantillaRecibo = Omit<Recibo, 'fechaRecibo'>;

/**
 * Datos de ejemplo. Se reutilizan para cualquier fecha consultada con el fin
 * de poder probar el componente mientras no existe el endpoint real.
 */
const PLANTILLAS_RECIBO: ReadonlyArray<PlantillaRecibo> = [
  {
    asn: 67996,
    estatus: 'CC',
    proveedor: 405,
    ordenes: 1,
    cajasPorRecibir: 3,
    cajasPrimerConteo: 0,
    cajasSegundoConteo: 0,
    diferenciaPrimerVsSegundo: 0
  },
  {
    asn: 67997,
    estatus: 'CC',
    proveedor: 405,
    ordenes: 2,
    cajasPorRecibir: 8,
    cajasPrimerConteo: 8,
    cajasSegundoConteo: 7,
    diferenciaPrimerVsSegundo: 1
  },
  {
    asn: 67998,
    estatus: 'CC',
    proveedor: 512,
    ordenes: 3,
    cajasPorRecibir: 12,
    cajasPrimerConteo: 12,
    cajasSegundoConteo: 12,
    diferenciaPrimerVsSegundo: 0
  },
  {
    asn: 68001,
    estatus: 'CE',
    proveedor: 220,
    ordenes: 1,
    cajasPorRecibir: 5,
    cajasPrimerConteo: 5,
    cajasSegundoConteo: 4,
    diferenciaPrimerVsSegundo: 1
  }
];

const LATENCIA_MS = 450;

@Injectable({ providedIn: 'root' })
export class ConsultaReciboService {

  /** Recibos simulados agrupados por fecha (yyyy-MM-dd). */
  private readonly recibosPorFecha = new Map<string, Recibo[]>();

  consultarRecibos(req: ConsultaReciboRequest): Observable<ConsultaReciboResponse> {
    return of(null).pipe(
      delay(LATENCIA_MS),
      map((): ConsultaReciboResponse => {
        const fechaISO = this.aISOFecha(req.fecha);
        if (!fechaISO) {
          return {
            success: false,
            error: 'La fecha recibida no es válida',
            code: '400',
            data: null
          };
        }

        const filas = this.recibosDelDia(fechaISO).map(recibo => ({ ...recibo }));
        return {
          success: true,
          error: '',
          code: '200',
          data: filas
        };
      })
    );
  }

  eliminarRecibo(req: AccionReciboRequest): Observable<AccionReciboResponse> {
    return of(null).pipe(
      delay(LATENCIA_MS),
      map((): AccionReciboResponse => {
        const fechaISO = this.aISOFecha(req.fecha);
        if (!fechaISO) {
          return this.errorAccion('La fecha recibida no es válida', '400');
        }

        const filas = this.recibosPorFecha.get(fechaISO);
        if (!filas) {
          return this.errorAccion('No hay registros para la fecha indicada', '404');
        }

        const indice = filas.findIndex(recibo => recibo.asn === Number(req.asn));
        if (indice === -1) {
          return this.errorAccion(`No se encontró el ASN ${req.asn}`, '404');
        }

        const [eliminado] = filas.splice(indice, 1);
        return {
          success: true,
          error: '',
          code: '200',
          data: { ...eliminado }
        };
      })
    );
  }

  cerrarEscaneo(req: AccionReciboRequest): Observable<AccionReciboResponse> {
    return of(null).pipe(
      delay(LATENCIA_MS),
      map((): AccionReciboResponse => {
        const fechaISO = this.aISOFecha(req.fecha);
        if (!fechaISO) {
          return this.errorAccion('La fecha recibida no es válida', '400');
        }

        const filas = this.recibosPorFecha.get(fechaISO);
        if (!filas) {
          return this.errorAccion('No hay registros para la fecha indicada', '404');
        }

        const recibo = filas.find(fila => fila.asn === Number(req.asn));
        if (!recibo) {
          return this.errorAccion(`No se encontró el ASN ${req.asn}`, '404');
        }

        // Estatus CE = escaneo cerrado.
        recibo.estatus = 'CE';

        return {
          success: true,
          error: '',
          code: '200',
          data: { ...recibo }
        };
      })
    );
  }

  private recibosDelDia(fechaISO: string): Recibo[] {
    let filas = this.recibosPorFecha.get(fechaISO);

    if (!filas) {
      filas = PLANTILLAS_RECIBO.map(plantilla => ({
        ...plantilla,
        fechaRecibo: fechaISO
      }));
      this.recibosPorFecha.set(fechaISO, filas);
    }

    return filas;
  }

  private errorAccion(error: string, code: string): AccionReciboResponse {
    return {
      success: false,
      error,
      code,
      data: null
    };
  }

  /** Acepta fechas dd-MM-yyyy o yyyy-MM-dd y devuelve yyyy-MM-dd. */
  private aISOFecha(fecha: string): string | null {
    const valor = (fecha || '').trim();

    const ddMMyyyy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(valor);
    if (ddMMyyyy) {
      return `${ddMMyyyy[3]}-${ddMMyyyy[2]}-${ddMMyyyy[1]}`;
    }

    const yyyyMMdd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
    if (yyyyMMdd) {
      return valor;
    }

    return null;
  }
}
