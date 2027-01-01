import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { type Alarma, anterior, leerAlarmas, proxima, revisar, textoFalta } from '../src/logica/alarmas.ts';

const BUENOS_AIRES = 'America/Argentina/Buenos_Aires';
const NUEVA_YORK = 'America/New_York'; // en 2027 adelanta el 14/3 a las 2 y atrasa el 7/11 a las 2

beforeEach(() => { process.env.TZ = BUENOS_AIRES; });

const ms = (texto: string) => new Date(texto).getTime();
const crear = (datos: Partial<Alarma> = {}): Alarma => ({
  id: 'a', hora: 7, minuto: 0, activa: true, label: 'Prueba', sonidoLabel: '',
  repeticion: 'diaria', desde: ms('2027-01-04T22:00:00'), ...datos,
});

// Avanza minuto a minuto, como la app abierta, y anota cada vez que suena algo
function simular(alarma: Alarma, desde: string, minutos: number, paso = 1): string[] {
  let alarmas = [alarma];
  const sonadas: string[] = [];
  for (let i = 0; i <= minutos; i += paso) {
    const ahora = new Date(ms(desde) + i * 60000);
    const r = revisar(alarmas, ahora);
    alarmas = r.alarmas;
    if (r.sonar.length) sonadas.push(ahora.toISOString());
  }
  return sonadas;
}

test('suena una sola vez, en el minuto justo', () => {
  assert.equal(revisar([crear()], new Date('2027-01-05T06:59:59')).sonar.length, 0);
  const r = revisar([crear()], new Date('2027-01-05T07:00:00'));
  assert.equal(r.sonar.length, 1);
  assert.equal(revisar(r.alarmas, new Date('2027-01-05T07:00:01')).sonar.length, 0);
});

test('una alarma a las 00:00 suena al cambiar el día y el mes', () => {
  const a = crear({ hora: 0, desde: ms('2027-01-31T23:58:00') });
  assert.equal(proxima(a, new Date('2027-01-31T23:58:00')).getTime(), ms('2027-02-01T00:00:00'));
  assert.equal(revisar([a], new Date('2027-02-01T00:00:00')).sonar.length, 1);
});

test('repetición: de lunes a viernes saltea el fin de semana, y al revés', () => {
  const viernes = new Date('2027-01-08T08:00:00');
  assert.equal(proxima(crear({ repeticion: 'lunes-viernes' }), viernes).getTime(), ms('2027-01-11T07:00:00'));
  assert.equal(proxima(crear({ repeticion: 'fines-semana' }), viernes).getTime(), ms('2027-01-09T07:00:00'));
  const unaSemana = simular(crear({ repeticion: 'lunes-viernes' }), '2027-01-04T22:00:00', 7 * 24 * 60);
  assert.equal(unaSemana.length, 5);
});

test('la alarma de una vez se apaga sola', () => {
  const r = revisar([crear({ repeticion: 'unica' })], new Date('2027-01-05T07:00:00'));
  assert.equal(r.sonar.length, 1);
  assert.equal(r.alarmas[0].activa, false);
});

test('dos alarmas de una vez en el mismo minuto suenan y se apagan las dos', () => {
  const dos = [crear({ id: 'a', repeticion: 'unica' }), crear({ id: 'b', repeticion: 'unica' })];
  const r = revisar(dos, new Date('2027-01-05T07:00:00'));
  assert.deepEqual(r.sonar.map(a => a.id), ['a', 'b']);
  assert.ok(r.alarmas.every(a => !a.activa));
});

test('app suspendida: con poco atraso suena igual, con mucho queda como perdida', () => {
  assert.equal(revisar([crear()], new Date('2027-01-05T07:10:00')).sonar.length, 1);
  const tarde = revisar([crear()], new Date('2027-01-05T07:10:01'));
  assert.equal(tarde.sonar.length, 0);
  assert.equal(tarde.perdidas[0].cuando, ms('2027-01-05T07:00:00'));
  assert.equal(revisar(tarde.alarmas, new Date('2027-01-05T07:10:02')).perdidas.length, 0);
});

test('app cerrada varios días: la diaria suena hoy, la de una vez quedó perdida el primer día', () => {
  const ahora = new Date('2027-01-08T07:02:00');
  assert.equal(revisar([crear()], ahora).sonar.length, 1);
  const unica = revisar([crear({ repeticion: 'unica' })], ahora);
  assert.equal(unica.sonar.length, 0);
  assert.equal(unica.perdidas[0].cuando, ms('2027-01-05T07:00:00'));
  assert.equal(unica.alarmas[0].activa, false);
});

test('una alarma apagada no suena ni se marca como perdida', () => {
  const r = revisar([crear({ activa: false })], new Date('2027-01-05T09:00:00'));
  assert.deepEqual([r.sonar.length, r.perdidas.length], [0, 0]);
});

test('se adelanta la hora: las 2:30 no existen y suena igual, una vez, a las 3:30', () => {
  process.env.TZ = NUEVA_YORK;
  const a = crear({ hora: 2, minuto: 30, desde: ms('2027-03-13T22:00:00') });
  assert.deepEqual(simular(a, '2027-03-13T22:00:00', 12 * 60), ['2027-03-14T07:30:00.000Z']);
});

test('se atrasa la hora: la 1:30 pasa dos veces y suena solo la primera', () => {
  process.env.TZ = NUEVA_YORK;
  const a = crear({ hora: 1, minuto: 30, desde: ms('2027-11-06T22:00:00') });
  assert.deepEqual(simular(a, '2027-11-06T22:00:00', 12 * 60), ['2027-11-07T05:30:00.000Z']);
});

test('el día del cambio de hora la alarma de las 7 sigue sonando a las 7', () => {
  process.env.TZ = NUEVA_YORK;
  const a = crear();
  assert.equal(proxima(a, new Date('2027-03-13T07:00:00')).getTime(), ms('2027-03-14T07:00:00'));
  assert.equal(textoFalta(a, new Date('2027-03-13T07:00:00')), 'en 23 h 0 min');
  assert.equal(anterior(a, new Date('2027-11-07T06:59:00')).getTime(), ms('2027-11-06T07:00:00'));
});

test('si corrigen el reloj hacia atrás, la alarma vuelve a contar desde ahí', () => {
  const a = crear({ desde: ms('2027-06-01T12:00:00') }); // el reloj estaba meses adelantado
  const r = revisar([a], new Date('2027-01-05T06:00:00'));
  assert.equal(r.sonar.length, 0);
  assert.equal(revisar(r.alarmas, new Date('2027-01-05T07:00:00')).sonar.length, 1);
});

test('texto de cuánto falta', () => {
  const a = crear();
  assert.equal(textoFalta(a, new Date('2027-01-05T06:59:30')), 'en 1 min');
  assert.equal(textoFalta(a, new Date('2027-01-05T05:30:00')), 'en 1 h 30 min');
  assert.equal(textoFalta(crear({ repeticion: 'lunes-viernes' }), new Date('2027-01-08T08:00:00')), 'en 2 d 23 h');
});

test('datos guardados rotos o de una versión anterior', () => {
  const ahora = new Date('2027-01-05T08:00:00');
  assert.deepEqual(leerAlarmas(null, ahora), []);
  assert.deepEqual(leerAlarmas('{roto', ahora), []);
  assert.deepEqual(leerAlarmas('{"a":1}', ahora), []);
  const vieja = { ...crear(), desde: undefined };
  const leidas = leerAlarmas(JSON.stringify([vieja, null, { ...vieja, hora: 99 }]), ahora);
  assert.equal(leidas.length, 1);
  assert.equal(leidas[0].desde, ahora.getTime()); // no suena de golpe la de las 7 de hoy
});
