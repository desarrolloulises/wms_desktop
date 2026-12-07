import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { url } from '../../../../variables';
import {
  AccionConteoRequest,
  AccionConteoResponse,
  ConsultaReciboRequest,
  ConsultaReciboResponse,
  ValidarReciboResponse
} from '../interfaces/consulta-recibo.interface';

@Injectable({ providedIn: 'root' })
export class ConsultaReciboService {

  private readonly baseUrl = `${url}/cedis/recibo`;
  private readonly http = inject(HttpClient);

  /** Lista de conteos de cajas por fecha. */
  obtenerConteoRecibos(
    req: ConsultaReciboRequest
  ): Observable<ConsultaReciboResponse> {
    return this.http.post<ConsultaReciboResponse>(
      `${this.baseUrl}/obtener-conteo-recibos`,
      req
    );
  }

  /** Valida que el ASN tenga proceso de recibo y devuelve su detalle. */
  validarReciboConteo(
    req: AccionConteoRequest
  ): Observable<ValidarReciboResponse> {
    return this.http.post<ValidarReciboResponse>(
      `${this.baseUrl}/validar-recibo-conteo-cajas`,
      req
    );
  }

  /** Cierra el conteo de cajas del recibo. */
  cerrarConteo(
    req: AccionConteoRequest
  ): Observable<AccionConteoResponse> {
    return this.http.post<AccionConteoResponse>(
      `${this.baseUrl}/cerrar-conteo-cajas-recibo`,
      req
    );
  }

  /** Borra/actualiza el conteo de cajas del recibo. */
  borrarConteo(
    req: AccionConteoRequest
  ): Observable<AccionConteoResponse> {
    return this.http.post<AccionConteoResponse>(
      `${this.baseUrl}/borrar-conteo-cajas-recibo`,
      req
    );
  }
}
