export interface RespuestaApi<T> {
  success: boolean;
  error: string;
  code: string;
  data: T | null;
}

export interface ProductoApi {
  sku: number;
  descripcion: string;
  precioVenta: number;
  estilo: string;
  color: string;
  tamanio: string;
}

export interface ProductoVenta extends ProductoApi {
  id: number;
  cantidad: number;
}

export interface ObtenerProductoRequest {
  sku: number;
}

export type ObtenerProductoResponse = RespuestaApi<ProductoApi>;

export interface FolioVentaData {
  folioVenta: number;
}

export type ObtenerFolioVentaResponse = RespuestaApi<FolioVentaData>;

export interface CerrarVentaProductoRequest {
  id: number;
  sku: number;
  precioVenta: number;
  cantidad: number;
}

export interface CerrarVentaRequest {
  folioVenta: number;
  numeroEmpleado: number | null;
  usuario: string;
  productos: CerrarVentaProductoRequest[];
}

export interface CerrarVentaData {
  ventaCerrada: boolean;
}

export type CerrarVentaResponse = RespuestaApi<CerrarVentaData>;
