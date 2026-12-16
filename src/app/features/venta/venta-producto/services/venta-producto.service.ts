import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { url } from '../../../../variables';
import {
  CerrarVentaRequest,
  CerrarVentaResponse,
  ObtenerFolioVentaResponse,
  ObtenerProductoRequest,
  ObtenerProductoResponse
} from '../interfaces/venta-producto.interface';

@Injectable({ providedIn: 'root' })
export class VentaProductoService {

  private readonly baseUrl = `${url}/cedis/venta-producto`;
  private readonly http = inject(HttpClient);

  /** Obtiene los datos del producto a partir de su SKU/UPC. */
  obtenerProducto(
    req: ObtenerProductoRequest
  ): Observable<ObtenerProductoResponse> {
    return this.http.post<ObtenerProductoResponse>(
      `${this.baseUrl}/obtener-producto`,
      req
    );
  }

  /** Genera el folio consecutivo para la venta. */
  obtenerFolioVenta(): Observable<ObtenerFolioVentaResponse> {
    return this.http.get<ObtenerFolioVentaResponse>(
      `${this.baseUrl}/obtener-folio-venta`
    );
  }

  /** Cierra la venta con el folio, empleado y productos capturados. */
  cerrarVenta(
    req: CerrarVentaRequest
  ): Observable<CerrarVentaResponse> {
    return this.http.post<CerrarVentaResponse>(
      `${this.baseUrl}/cerrar-venta`,
      req
    );
  }
}
