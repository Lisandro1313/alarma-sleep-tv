import { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, Modal, Animated, TextInput } from 'react-native';
import { Audio } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Boton from '../components/Boton';
import { useReloj } from '../hooks/useReloj';
import {
  type Alarma, type Perdida, formatHora, leerAlarmas, revisar, textoFalta,
} from '../logica/alarmas';
import { formatTiempo, segundosRestantes } from '../logica/tiempo';

const CLAVE = 'alarmas_v2';
const SNOOZE_MINUTOS = 5;

const SONIDOS = [
  { label: '🔔 Clásica', archivo: require('../../assets/sonidos/alarma-clasica.wav') },
  { label: '🎵 Suave', archivo: require('../../assets/sonidos/alarma-suave.wav') },
  { label: '📣 Fuerte', archivo: require('../../assets/sonidos/alarma-fuerte.wav') },
];

const LABELS_RAPIDOS = ['Medicación 💊', 'Doctor 🏥', 'Desayuno 🍳', 'Ejercicio 🏃', 'Trabajo 💼', 'Dormir 🛏️'];

const REPETICIONES = [
  { key: 'unica', label: 'Una vez' },
  { key: 'diaria', label: 'Todos los días' },
  { key: 'lunes-viernes', label: 'Lun - Vie' },
  { key: 'fines-semana', label: 'Sáb - Dom' },
] as const;

const dos = (n: number) => String(n).padStart(2, '0');

type Props = { onSonando: (suena: boolean) => void };

export default function AlarmaScreen({ onSonando }: Props) {
  const { ahora, horas, minutos } = useReloj();
  const [alarmas, setAlarmas] = useState<Alarma[]>([]);
  const [cargado, setCargado] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState(false);
  const [perdidas, setPerdidas] = useState<Perdida[]>([]);

  const [modalVisible, setModalVisible] = useState(false);
  const [horaSelec, setHoraSelec] = useState(7);
  const [minSelec, setMinSelec] = useState(0);
  const [sonidoIdx, setSonidoIdx] = useState(0);
  const [labelInput, setLabelInput] = useState('');
  const [repeticion, setRepeticion] = useState<Alarma['repeticion']>('diaria');

  // Es una fila: si dos alarmas coinciden, suena la primera y al apagarla sigue la otra
  const [cola, setCola] = useState<Alarma[]>([]);
  const [pospuestas, setPospuestas] = useState<{ alarma: Alarma; hasta: number }[]>([]);
  const [sinSonido, setSinSonido] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const sonando: Alarma | undefined = cola[0];
  const pospuesta = sonando ? undefined : pospuestas[0];

  useEffect(() => {
    AsyncStorage.getItem(CLAVE)
      .then(texto => setAlarmas(leerAlarmas(texto, new Date())))
      .catch(() => {})
      .finally(() => setCargado(true));
  }, []);

  // Se revisa en cada segundo del reloj y al volver a la app
  useEffect(() => {
    if (!cargado) return;
    const r = revisar(alarmas, ahora);
    if (r.alarmas !== alarmas) guardar(r.alarmas);
    if (r.perdidas.length) setPerdidas(p => [...p, ...r.perdidas]);

    const vencidas = pospuestas.filter(p => p.hasta <= ahora.getTime());
    if (vencidas.length) setPospuestas(pospuestas.filter(p => !vencidas.includes(p)));

    const nuevas = [...vencidas.map(p => p.alarma), ...r.sonar];
    if (nuevas.length) {
      setModalVisible(false);
      setCola(c => [...c, ...nuevas.filter(n => !c.some(x => x.id === n.id))]);
    }
  }, [ahora, cargado]);

  // El sonido depende de qué alarma está primera: al cambiar o apagarse, se corta solo
  useEffect(() => {
    onSonando(!!sonando);
    if (!sonando) return;
    let vigente = true;
    let sonido: Audio.Sound | undefined;
    setSinSonido(false);

    const { archivo } = SONIDOS.find(s => s.label === sonando.sonidoLabel) ?? SONIDOS[0];
    Audio.Sound.createAsync(archivo, { shouldPlay: true, isLooping: true, volume: 1 })
      .then(r => {
        if (vigente) sonido = r.sound;
        else r.sound.unloadAsync(); // la apagaron mientras cargaba
      })
      .catch(() => { if (vigente) setSinSonido(true); });

    const pulso = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.12, duration: 350, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
      ])
    );
    pulso.start();

    return () => {
      vigente = false;
      pulso.stop();
      sonido?.unloadAsync().catch(() => {});
    };
  }, [sonando?.id]);

  const guardar = (nuevas: Alarma[]) => {
    setAlarmas(nuevas);
    AsyncStorage.setItem(CLAVE, JSON.stringify(nuevas))
      .then(() => setErrorGuardar(false))
      .catch(() => setErrorGuardar(true));
  };

  const agregarAlarma = () => {
    guardar([...alarmas, {
      id: Date.now().toString(),
      hora: horaSelec,
      minuto: minSelec,
      activa: true,
      label: labelInput.trim() || 'Alarma',
      sonidoLabel: SONIDOS[sonidoIdx].label,
      repeticion,
      desde: Date.now(),
    }]);
    setModalVisible(false);
    setLabelInput('');
    setRepeticion('diaria');
    setSonidoIdx(0);
  };

  const toggleAlarma = (id: string) => {
    guardar(alarmas.map(a => a.id === id ? { ...a, activa: !a.activa, desde: Date.now() } : a));
  };

  const eliminarAlarma = (id: string) => guardar(alarmas.filter(a => a.id !== id));

  const apagar = () => setCola(c => c.slice(1));

  const snooze = () => {
    if (!sonando) return;
    setPospuestas(p => [...p, { alarma: sonando, hasta: Date.now() + SNOOZE_MINUTOS * 60 * 1000 }]);
    apagar();
  };

  const cancelarSnooze = () => setPospuestas(p => p.slice(1));

  const labelRepeticion = (r: Alarma['repeticion']) =>
    REPETICIONES.find(x => x.key === r)?.label ?? '';

  return (
    <View style={styles.container}>
      {/* Hora actual */}
      <Text style={styles.horaActual}>{horas}:{minutos}</Text>

      <Boton
        style={styles.btnAgregar}
        onPress={() => { setHoraSelec(7); setMinSelec(0); setModalVisible(true); }}
      >
        <Text style={styles.btnAgregarText}>＋  Nueva alarma</Text>
      </Boton>

      <Text style={styles.aviso}>
        Suenan solo con esta app abierta en pantalla. Para algo importante, como un remedio,
        usá también el despertador del teléfono.
      </Text>

      <ScrollView style={styles.lista} contentContainerStyle={{ gap: 12, paddingBottom: 40 }}>
        {perdidas.map(p => (
          <View key={`${p.id}-${p.cuando}`} style={styles.perdida} accessibilityRole="alert">
            <Text style={styles.perdidaTexto}>
              No sonó: {p.label}, {new Date(p.cuando).toLocaleString('es-AR', {
                weekday: 'long', day: 'numeric', month: 'numeric',
                hour: '2-digit', minute: '2-digit', hour12: false,
              })}. La app no estaba abierta.
            </Text>
            <Boton style={styles.perdidaBtn} onPress={() => setPerdidas(l => l.filter(x => x !== p))}>
              <Text style={styles.perdidaBtnTexto}>Entendido</Text>
            </Boton>
          </View>
        ))}
        {errorGuardar && (
          <Text style={styles.error} accessibilityRole="alert">
            No se pudo guardar: los cambios se pierden al cerrar la app.
          </Text>
        )}
        {cargado && alarmas.length === 0 && (
          <View style={styles.vacio}>
            <Text style={styles.vacioEmoji}>⏰</Text>
            <Text style={styles.vacioTexto}>No hay alarmas configuradas</Text>
            <Text style={styles.vacioSub}>Tocá "Nueva alarma" para agregar una</Text>
          </View>
        )}
        {alarmas.map(a => (
          <View key={a.id} style={[styles.alarmaCard, !a.activa && styles.alarmaCardInactiva]}>
            <View style={styles.alarmaInfo}>
              <View style={styles.alarmaHoraRow}>
                <Text style={[styles.alarmaHora, !a.activa && styles.alarmaHoraInactiva]}>
                  {formatHora(a.hora, a.minuto)}
                </Text>
                {a.activa && (
                  <Text style={styles.alarmaEn}>{textoFalta(a, ahora)}</Text>
                )}
              </View>
              <Text style={styles.alarmaLabel}>{a.label}</Text>
              <Text style={styles.alarmaMetadata}>
                {a.sonidoLabel} · {labelRepeticion(a.repeticion)}
              </Text>
            </View>
            <View style={styles.alarmaAcciones}>
              <Boton
                style={[styles.toggleBtn, a.activa && styles.toggleBtnActivo]}
                onPress={() => toggleAlarma(a.id)}
                accessibilityRole="switch"
                accessibilityState={{ checked: a.activa }}
                aria-checked={a.activa}
                accessibilityLabel={`${a.label}, ${formatHora(a.hora, a.minuto)}`}
              >
                <Text style={[styles.toggleBtnText, a.activa && styles.toggleBtnTextActivo]}>
                  {a.activa ? 'ON' : 'OFF'}
                </Text>
              </Boton>
              <Boton
                style={styles.iconoBtn}
                onPress={() => eliminarAlarma(a.id)}
                accessibilityLabel={`Eliminar ${a.label}, ${formatHora(a.hora, a.minuto)}`}
              >
                <Text style={styles.eliminarBtn}>🗑</Text>
              </Boton>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Modal nueva alarma */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        supportedOrientations={['landscape', 'portrait']}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitulo}>⏰ Nueva alarma</Text>

              {/* Selector hora */}
              <View style={styles.selectorRow}>
                <View style={styles.selectorCol}>
                  <Boton onPress={() => setHoraSelec(h => (h + 1) % 24)} accessibilityLabel="Una hora más">
                    <Text style={styles.selectorArrow}>▲</Text>
                  </Boton>
                  <Text style={styles.selectorValor}>{dos(horaSelec)}</Text>
                  <Boton onPress={() => setHoraSelec(h => (h + 23) % 24)} accessibilityLabel="Una hora menos">
                    <Text style={styles.selectorArrow}>▼</Text>
                  </Boton>
                </View>
                <Text style={styles.selectorDos}>:</Text>
                <View style={styles.selectorCol}>
                  <Boton onPress={() => setMinSelec(m => (m + 5) % 60)} accessibilityLabel="Cinco minutos más">
                    <Text style={styles.selectorArrow}>▲</Text>
                  </Boton>
                  <Text style={styles.selectorValor}>{dos(minSelec)}</Text>
                  <Boton onPress={() => setMinSelec(m => (m + 55) % 60)} accessibilityLabel="Cinco minutos menos">
                    <Text style={styles.selectorArrow}>▼</Text>
                  </Boton>
                </View>
              </View>

              {/* Etiqueta */}
              <Text style={styles.secLabel}>Etiqueta</Text>
              <View style={styles.labelsRapidos}>
                {LABELS_RAPIDOS.map(lbl => (
                  <Boton
                    key={lbl}
                    style={[styles.labelChip, labelInput === lbl && styles.labelChipActivo]}
                    onPress={() => setLabelInput(lbl)}
                    aria-pressed={labelInput === lbl}
                    accessibilityState={{ selected: labelInput === lbl }}
                  >
                    <Text style={[styles.labelChipText, labelInput === lbl && styles.labelChipTextActivo]}>
                      {lbl}
                    </Text>
                  </Boton>
                ))}
              </View>
              <TextInput
                style={styles.labelInput}
                value={labelInput}
                onChangeText={setLabelInput}
                placeholder="O escribí tu propia etiqueta..."
                placeholderTextColor="#ffffff99"
                accessibilityLabel="Etiqueta"
                maxLength={30}
              />

              {/* Repetición */}
              <Text style={styles.secLabel}>Repetición</Text>
              <View style={styles.repeticionRow}>
                {REPETICIONES.map(r => (
                  <Boton
                    key={r.key}
                    style={[styles.repBtn, repeticion === r.key && styles.repBtnActivo]}
                    onPress={() => setRepeticion(r.key)}
                    aria-pressed={repeticion === r.key}
                    accessibilityState={{ selected: repeticion === r.key }}
                  >
                    <Text style={[styles.repBtnText, repeticion === r.key && styles.repBtnTextActivo]}>
                      {r.label}
                    </Text>
                  </Boton>
                ))}
              </View>

              {/* Sonido */}
              <Text style={styles.secLabel}>Sonido</Text>
              <View style={styles.sonidosRow}>
                {SONIDOS.map((s, i) => (
                  <Boton
                    key={i}
                    style={[styles.sonidoBtn, sonidoIdx === i && styles.sonidoBtnActivo]}
                    onPress={() => setSonidoIdx(i)}
                    aria-pressed={sonidoIdx === i}
                    accessibilityState={{ selected: sonidoIdx === i }}
                  >
                    <Text style={[styles.sonidoBtnText, sonidoIdx === i && styles.sonidoBtnTextActivo]}>
                      {s.label}
                    </Text>
                  </Boton>
                ))}
              </View>

              <View style={styles.modalBotones}>
                <Boton
                  style={styles.modalBtnCancelar}
                  onPress={() => { setModalVisible(false); setLabelInput(''); }}
                >
                  <Text style={styles.modalBtnCancelarText}>Cancelar</Text>
                </Boton>
                <Boton style={styles.modalBtnGuardar} onPress={agregarAlarma}>
                  <Text style={styles.modalBtnGuardarText}>Guardar</Text>
                </Boton>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Alarma sonando o pospuesta */}
      <Modal
        visible={!!sonando || !!pospuesta}
        animationType="fade"
        statusBarTranslucent
        supportedOrientations={['landscape', 'portrait']}
        onRequestClose={() => {}} // "atrás" no la apaga sin querer
      >
        <ScrollView style={styles.fondo} contentContainerStyle={styles.alarmaDisparando}>
          {sonando && (
            <>
              <Animated.Text style={[styles.alarmaDisparandoEmoji, { transform: [{ scale: pulseAnim }] }]}>
                ⏰
              </Animated.Text>
              <Text style={styles.alarmaDisparandoHora}>{formatHora(sonando.hora, sonando.minuto)}</Text>
              <Text style={styles.alarmaDisparandoLabel} accessibilityRole="alert">{sonando.label}</Text>
              {sinSonido && <Text style={styles.error}>No se pudo reproducir el sonido.</Text>}
              <View style={styles.alarmaButtons}>
                <Boton style={styles.snoozeBtn} onPress={snooze}>
                  <Text style={styles.snoozeBtnText}>😴 Posponer {SNOOZE_MINUTOS} min</Text>
                </Boton>
                <Boton style={styles.apagarBtn} onPress={apagar}>
                  <Text style={styles.apagarBtnText}>Apagar</Text>
                </Boton>
              </View>
            </>
          )}
          {pospuesta && (
            <>
              <Text style={styles.snoozeEmoji}>😴</Text>
              <Text style={styles.snoozeTexto}>{pospuesta.alarma.label}</Text>
              <Text style={styles.snoozeSub}>
                Vuelve a sonar en {formatTiempo(segundosRestantes(pospuesta.hasta, ahora.getTime()))}
              </Text>
              <Boton style={styles.cancelarSnoozeBtn} onPress={cancelarSnooze}>
                <Text style={styles.cancelarSnoozeBtnText}>Apagar del todo</Text>
              </Boton>
            </>
          )}
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#050510', padding: 24 },
  horaActual: {
    fontSize: 72, fontWeight: '100', color: '#fff',
    textAlign: 'center', marginBottom: 24, letterSpacing: 4,
  },
  btnAgregar: {
    backgroundColor: '#ffffff11', borderRadius: 16,
    paddingVertical: 18, alignItems: 'center',
    borderWidth: 1, borderColor: '#4FC3F744', marginBottom: 24,
  },
  btnAgregarText: { color: '#4FC3F7', fontSize: 22, fontWeight: '300' },
  lista: { flex: 1 },
  vacio: { alignItems: 'center', paddingVertical: 60 },
  vacioEmoji: { fontSize: 60, marginBottom: 16 },
  vacioTexto: { color: '#ffffffaa', fontSize: 20 },
  vacioSub: { color: '#ffffffaa', fontSize: 14, marginTop: 8 },
  alarmaCard: {
    backgroundColor: '#ffffff0d', borderRadius: 16, padding: 20,
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#ffffff11',
  },
  alarmaCardInactiva: { backgroundColor: '#ffffff05' },
  alarmaInfo: { flex: 1 },
  alarmaHoraRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  alarmaHora: { fontSize: 48, fontWeight: '200', color: '#fff', letterSpacing: 2 },
  alarmaHoraInactiva: { color: '#ffffffaa' },
  alarmaEn: { color: '#4FC3F7', fontSize: 13 },
  alarmaLabel: { color: '#ffffffcc', fontSize: 16, marginTop: 4, fontWeight: '500' },
  alarmaMetadata: { color: '#ffffffaa', fontSize: 12, marginTop: 3 },
  alarmaAcciones: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  toggleBtn: {
    minHeight: 44, justifyContent: 'center', paddingHorizontal: 16,
    backgroundColor: '#ffffff11', borderRadius: 24,
    borderWidth: 1, borderColor: '#ffffff22',
  },
  toggleBtnActivo: { backgroundColor: '#4FC3F722', borderColor: '#4FC3F7' },
  toggleBtnText: { color: '#ffffffaa', fontWeight: '700', fontSize: 14 },
  toggleBtnTextActivo: { color: '#4FC3F7' },
  eliminarBtn: { fontSize: 24, color: '#ffffffcc' },
  iconoBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },

  aviso: { color: '#ffffffaa', fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 20 },
  error: { color: '#FF8A80', fontSize: 15, textAlign: 'center' },
  perdida: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 16,
    borderRadius: 16, borderWidth: 1, borderColor: '#FFB74D', backgroundColor: '#FFB74D14',
  },
  perdidaTexto: { color: '#FFE0B2', fontSize: 15, lineHeight: 21, flexGrow: 1, flexShrink: 1, flexBasis: 220 },
  perdidaBtn: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 24, borderWidth: 1, borderColor: '#FFB74D' },
  perdidaBtnTexto: { color: '#FFE0B2', fontWeight: '600' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalScroll: { justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#0d0d1f', borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 28, paddingBottom: 40,
  },
  modalTitulo: {
    color: '#fff', fontSize: 22, fontWeight: '600',
    marginBottom: 24, textAlign: 'center',
  },
  selectorRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 12, marginBottom: 24,
  },
  selectorCol: { alignItems: 'center', gap: 4 },
  selectorArrow: { color: '#4FC3F7', fontSize: 26, padding: 8 },
  selectorValor: { fontSize: 54, fontWeight: '200', color: '#fff', minWidth: 76, textAlign: 'center' },
  selectorDos: { fontSize: 54, fontWeight: '200', color: '#fff', marginTop: -8 },

  secLabel: { color: '#ffffffaa', fontSize: 12, letterSpacing: 1, marginBottom: 10, marginTop: 4, textTransform: 'uppercase' },
  labelsRapidos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  labelChip: {
    paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: '#ffffff0d', borderRadius: 20,
    borderWidth: 1, borderColor: '#ffffff1a',
  },
  labelChipActivo: { backgroundColor: '#4FC3F722', borderColor: '#4FC3F7' },
  labelChipText: { color: '#ffffffaa', fontSize: 13 },
  labelChipTextActivo: { color: '#4FC3F7' },
  labelInput: {
    backgroundColor: '#ffffff0d', borderRadius: 12, padding: 14,
    color: '#fff', fontSize: 15, borderWidth: 1, borderColor: '#ffffff1a',
    marginBottom: 16,
  },

  repeticionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  repBtn: {
    paddingHorizontal: 14, paddingVertical: 9,
    backgroundColor: '#ffffff0d', borderRadius: 20,
    borderWidth: 1, borderColor: '#ffffff1a',
  },
  repBtnActivo: { backgroundColor: '#4FC3F722', borderColor: '#4FC3F7' },
  repBtnText: { color: '#ffffffaa', fontSize: 13 },
  repBtnTextActivo: { color: '#4FC3F7', fontWeight: '600' },

  sonidosRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  sonidoBtn: {
    flex: 1, paddingVertical: 12,
    backgroundColor: '#ffffff0d', borderRadius: 12,
    alignItems: 'center', borderWidth: 1, borderColor: '#ffffff1a',
  },
  sonidoBtnActivo: { backgroundColor: '#4FC3F722', borderColor: '#4FC3F7' },
  sonidoBtnText: { color: '#ffffffaa', fontSize: 13 },
  sonidoBtnTextActivo: { color: '#4FC3F7' },

  modalBotones: { flexDirection: 'row', gap: 12 },
  modalBtnCancelar: {
    flex: 1, paddingVertical: 16, borderRadius: 12,
    backgroundColor: '#ffffff0d', alignItems: 'center',
    borderWidth: 1, borderColor: '#ffffff1a',
  },
  modalBtnCancelarText: { color: '#ffffffaa', fontSize: 16 },
  modalBtnGuardar: {
    flex: 1, paddingVertical: 16, borderRadius: 12,
    backgroundColor: '#4FC3F7', alignItems: 'center',
  },
  modalBtnGuardarText: { color: '#000', fontWeight: '700', fontSize: 16 },

  fondo: { flex: 1, backgroundColor: '#050510' },
  alarmaDisparando: {
    flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 40,
  },
  alarmaDisparandoEmoji: { fontSize: 100 },
  alarmaDisparandoHora: { fontSize: 88, fontWeight: '100', color: '#fff', letterSpacing: 6 },
  alarmaDisparandoLabel: { fontSize: 26, color: '#4FC3F7', fontWeight: '300', textAlign: 'center' },
  alarmaButtons: { gap: 16, width: '100%', marginTop: 20 },
  snoozeBtn: {
    paddingVertical: 18, borderRadius: 50, alignItems: 'center',
    backgroundColor: '#ffffff11', borderWidth: 1, borderColor: '#ffffff33',
  },
  snoozeBtnText: { color: '#ffffffaa', fontSize: 20 },
  apagarBtn: {
    paddingVertical: 20, borderRadius: 50, alignItems: 'center',
    backgroundColor: '#4FC3F7',
  },
  apagarBtnText: { color: '#000', fontSize: 24, fontWeight: '700' },

  snoozeEmoji: { fontSize: 80, marginBottom: 8 },
  snoozeTexto: { fontSize: 36, color: '#fff', fontWeight: '200' },
  snoozeSub: { fontSize: 20, color: '#ffffffaa' },
  cancelarSnoozeBtn: {
    marginTop: 40, paddingHorizontal: 40, paddingVertical: 16,
    backgroundColor: '#ffffff11', borderRadius: 40,
    borderWidth: 1, borderColor: '#ffffff33',
  },
  cancelarSnoozeBtnText: { color: '#ffffffaa', fontSize: 18 },
});
