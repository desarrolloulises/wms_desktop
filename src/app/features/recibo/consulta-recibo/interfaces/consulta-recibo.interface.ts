export interface Recibo {
  asn: number;
  estatus: string;
  proveedor: number;
  /** Fecha en formato yyyy-MM-dd. */
  fechaRecibo: string;
  ordenes: number;
  cajasPorRecibir: number;
  cajasPrimerConteo: number;
  cajasSegundoConteo: number;
  diferenciaPrimerVsSegundo: number;
}

export interface ConsultaReciboRequest {
  /** Fecha en formato dd-MM-yyyy. */
  fecha: string;
}

export interface ConsultaReciboResponse {
  success: boolean;
  error: string;
  code: string;
  data: Recibo[] | null;
}

export interface AccionReciboRequest {
  asn: number;
  /** Fecha en formato dd-MM-yyyy. */
  fecha: string;
}

export interface AccionReciboResponse {
  success: boolean;
  error: string;
  code: string;
  data: Recibo | null;
}
