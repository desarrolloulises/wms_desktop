export interface ColumnaDinamica {
  nombre: string;
  tipo: string;
  /** Etiqueta amigable para mostrar en UI/exportación (opcional). */
  etiqueta?: string;
}

export type FilaDinamica = Record<string, unknown>;

export interface DatosTablaRecibo {
  columnas: ColumnaDinamica[];
  filas: FilaDinamica[];
}

export interface ConsultaReciboRequest {
  /** Fecha en formato dd-MM-yyyy (ej. 04-12-2026). */
  fechaConsulta: string;
  usuario: string;
}

export interface AccionConteoRequest {
  asn: number;
  usuario: string;
}

export interface RespuestaApi<T> {
  success: boolean;
  error: string;
  code: string;
  data: T | null;
}

export type ConsultaReciboResponse = RespuestaApi<DatosTablaRecibo>;

export type ValidarReciboResponse = RespuestaApi<DatosTablaRecibo>;

export interface AccionConteoData {
  esCerrado?: boolean;
  esBorrado?: boolean;
}

export type AccionConteoResponse = RespuestaApi<AccionConteoData>;
