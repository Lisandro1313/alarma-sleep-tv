/** Segundos que faltan para `fin`. Se mide contra el reloj: un intervalo solo se atrasa. */
export function segundosRestantes(fin: number, ahora: number): number {
  return Math.max(0, Math.ceil((fin - ahora) / 1000));
}

export function formatTiempo(seg: number): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(seg / 3600);
  const resto = `${dos(Math.floor((seg % 3600) / 60))}:${dos(seg % 60)}`;
  return h > 0 ? `${h}:${resto}` : resto;
}
