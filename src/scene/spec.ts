import data from './assembly.json';

export type Vec3 = [number, number, number];

export interface FlapSpec {
  id: string;
  /** Lado del archivo STL donde está la solapa: «-x», «+y»… */
  lado: string;
  eje: 'x' | 'y';
  punto: Vec3;
  /** Giro que la lleva de abierta y plana (0°) a plegada (±180°). */
  plegado: number;
  orden: 1 | 2;
}

export interface PortfolioSpec {
  id: number;
  archivo: string;
  color: string;
  posicion: Vec3;
  giroZ: number;
  centro: Vec3;
  /** Grados que deben haberse abierto las solapas de orden 1 antes de mover las de orden 2. */
  esperaSegunda?: number;
  solapas: FlapSpec[];
}

export interface AssemblySpec {
  raiz: { rotacionX: number; escala: number };
  bisagra: { punto: Vec3; abierta: number };
  cierre: { bloqueado: number };
  portfolios: PortfolioSpec[];
}

export const assembly = data as unknown as AssemblySpec;
