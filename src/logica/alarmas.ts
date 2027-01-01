// Reglas de las alarmas, sin React: recibe la hora, así se puede probar con cualquier fecha.

export type Repeticion = 'unica' | 'diaria' | 'lunes-viernes' | 'fines-semana';

export interface Alarma {
  id: string;
  hora: number;
  minuto: number;
  activa: boolean;
  label: string;
  sonidoLabel: string;
  repeticion: Repeticion;
  /** Hasta qué momento ya se revisó (ms). Lo anterior a esto no vuelve a sonar. */
  desde: number;
}

export interface Perdida {
  id: string;
  label: string;
  cuando: number;
}

/** Si la app estuvo suspendida, una alarma todavía suena con hasta este atraso. */
export const TOLERANCIA_MS = 10 * 60 * 1000;

const REPETICIONES: Repeticion[] = ['unica', 'diaria', 'lunes-viernes', 'fines-semana'];

function tocaEseDia(repeticion: Repeticion, fecha: Date): boolean {
  const finde = fecha.getDay() === 0 || fecha.getDay() === 6;
  if (repeticion === 'lunes-viernes') return !finde;
  if (repeticion === 'fines-semana') return finde;
  return true;
}

// Se suma por día del calendario y no de a 24 horas: el día del cambio de hora dura 23 o 25.
function enDia(a: Alarma, base: Date, dias: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + dias, a.hora, a.minuto);
}

/** Primera vez que suena después de `desde`. */
export function proxima(a: Alarma, desde: Date): Date {
  for (let dias = 0; ; dias++) {
    const fecha = enDia(a, desde, dias);
    if (fecha > desde && tocaEseDia(a.repeticion, fecha)) return fecha;
  }
}

/** Última vez que le tocaba sonar, contando este instante. */
export function anterior(a: Alarma, ahora: Date): Date {
  for (let dias = 0; ; dias--) {
    const fecha = enDia(a, ahora, dias);
    if (fecha <= ahora && tocaEseDia(a.repeticion, fecha)) return fecha;
  }
}

/**
 * Decide qué alarmas suenan ahora y cuáles se perdieron.
 * Compara contra `desde` en vez de preguntar "¿es la hora justa?": así no se saltea
 * ninguna si el sistema frenó la app, ni suena dos veces cuando se atrasa el reloj.
 */
export function revisar(alarmas: Alarma[], ahora: Date) {
  const sonar: Alarma[] = [];
  const perdidas: Perdida[] = [];
  let cambio = false;

  const nuevas = alarmas.map(a => {
    if (!a.activa) return a;
    // Corrigieron el reloj del aparato hacia atrás: se empieza a contar de nuevo
    if (a.desde > ahora.getTime()) {
      cambio = true;
      return { ...a, desde: ahora.getTime() };
    }

    const cuando = a.repeticion === 'unica' ? proxima(a, new Date(a.desde)) : anterior(a, ahora);
    if (cuando > ahora || cuando.getTime() <= a.desde) return a;

    cambio = true;
    if (ahora.getTime() - cuando.getTime() <= TOLERANCIA_MS) sonar.push(a);
    else perdidas.push({ id: a.id, label: a.label, cuando: cuando.getTime() });
    return { ...a, desde: ahora.getTime(), activa: a.repeticion !== 'unica' };
  });

  return { alarmas: cambio ? nuevas : alarmas, sonar, perdidas };
}

export function formatHora(hora: number, minuto: number): string {
  return `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;
}

export function textoFalta(a: Alarma, ahora: Date): string {
  const minutos = Math.ceil((proxima(a, ahora).getTime() - ahora.getTime()) / 60000);
  const horas = Math.floor(minutos / 60);
  if (horas >= 24) return `en ${Math.floor(horas / 24)} d ${horas % 24} h`;
  if (horas > 0) return `en ${horas} h ${minutos % 60} min`;
  return `en ${minutos} min`;
}

/** Lee lo guardado en el aparato. Lo que no sirve se descarta, sin romper la app. */
export function leerAlarmas(texto: string | null, ahora: Date): Alarma[] {
  let datos: unknown;
  try {
    datos = JSON.parse(texto ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(datos)) return [];

  const entre = (n: unknown, max: number) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= max;
  return datos
    .filter(a => a && typeof a.id === 'string' && entre(a.hora, 23) && entre(a.minuto, 59)
      && REPETICIONES.includes(a.repeticion))
    .map(a => ({
      id: a.id,
      hora: a.hora,
      minuto: a.minuto,
      activa: a.activa === true,
      label: typeof a.label === 'string' ? a.label : 'Alarma',
      sonidoLabel: typeof a.sonidoLabel === 'string' ? a.sonidoLabel : '',
      repeticion: a.repeticion,
      // Las versiones anteriores no guardaban este dato
      desde: Number.isFinite(a.desde) ? a.desde : ahora.getTime(),
    }));
}
