import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, Modal, Animated, TextInput,
} from 'react-native';
import { Audio } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useReloj } from '../hooks/useReloj';

interface Alarma {
  id: string;
  hora: number;
  minuto: number;
  activa: boolean;
  label: string;
  sonidoLabel: string;
  repeticion: 'unica' | 'diaria' | 'lunes-viernes' | 'fines-semana';
}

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

const SNOOZE_MINUTOS = 5;

export default function AlarmaScreen() {
  const { ahora, horas, minutos } = useReloj();
  const [alarmas, setAlarmas] = useState<Alarma[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [horaSelec, setHoraSelec] = useState(7);
  const [minSelec, setMinSelec] = useState(0);
  const [sonidoIdx, setSonidoIdx] = useState(0);
  const [labelInput, setLabelInput] = useState('');
  const [repeticion, setRepeticion] = useState<Alarma['repeticion']>('diaria');
  const [alarmaDisparando, setAlarmaDisparando] = useState<Alarma | null>(null);
  const [snoozeActivo, setSnoozeActivo] = useState(false);
  const soundRef = useRef<Audio.Sound | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const snoozeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimoMinutoRef = useRef(new Date().getMinutes());

  useEffect(() => {
    AsyncStorage.getItem('alarmas_v2').then(raw => {
      if (raw) setAlarmas(JSON.parse(raw));
    });
    return () => {
      soundRef.current?.unloadAsync();
      if (snoozeRef.current) clearTimeout(snoozeRef.current);
    };
  }, []);

  // Revisar las alarmas una vez por minuto, apenas cambia
  useEffect(() => {
    if (ahora.getMinutes() === ultimoMinutoRef.current) return;
    ultimoMinutoRef.current = ahora.getMinutes();
    const activas = alarmas.filter(a => a.activa);

    const diaActual = ahora.getDay(); // 0=Dom, 1=Lun ... 6=Sab

    for (const a of activas) {
      if (a.hora !== ahora.getHours() || a.minuto !== ahora.getMinutes()) continue;

      // Verificar repetición
      const debeDisparar = (() => {
        if (a.repeticion === 'diaria') return true;
        if (a.repeticion === 'unica') return true;
        if (a.repeticion === 'lunes-viernes') return diaActual >= 1 && diaActual <= 5;
        if (a.repeticion === 'fines-semana') return diaActual === 0 || diaActual === 6;
        return false;
      })();

      if (debeDisparar) {
        disparar(a);
        // Si es única, desactivarla
        if (a.repeticion === 'unica') {
          guardar(alarmas.map(x => x.id === a.id ? { ...x, activa: false } : x));
        }
      }
    }
  }, [ahora]);

  const guardar = async (nuevas: Alarma[]) => {
    setAlarmas(nuevas);
    await AsyncStorage.setItem('alarmas_v2', JSON.stringify(nuevas));
  };

  const agregarAlarma = async () => {
    const sonido = SONIDOS[sonidoIdx];
    const nueva: Alarma = {
      id: Date.now().toString(),
      hora: horaSelec,
      minuto: minSelec,
      activa: true,
      label: labelInput.trim() || 'Alarma',
      sonidoLabel: sonido.label,
      repeticion,
    };
    await guardar([...alarmas, nueva]);
    setModalVisible(false);
    setLabelInput('');
    setRepeticion('diaria');
    setSonidoIdx(0);
  };

  const toggleAlarma = async (id: string) => {
    await guardar(alarmas.map(a => a.id === id ? { ...a, activa: !a.activa } : a));
  };

  const eliminarAlarma = async (id: string) => {
    await guardar(alarmas.filter(a => a.id !== id));
  };

  const disparar = async (alarma: Alarma) => {
    if (snoozeRef.current) clearTimeout(snoozeRef.current);
    setAlarmaDisparando(alarma);
    setSnoozeActivo(false);
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.12, duration: 350, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
      ])
    ).start();
    try {
      await soundRef.current?.unloadAsync();
      const { sound } = await Audio.Sound.createAsync(
        (SONIDOS.find(s => s.label === alarma.sonidoLabel) ?? SONIDOS[0]).archivo,
        { shouldPlay: true, isLooping: true, volume: 1 }
      );
      soundRef.current = sound;
    } catch {}
  };

  const silenciar = async () => {
    pulseAnim.stopAnimation();
    pulseAnim.setValue(1);
    const sonido = soundRef.current;
    soundRef.current = null;
    try { await sonido?.unloadAsync(); } catch {}
  };

  // Primero se cierra la pantalla: aunque falle el audio, la alarma se puede apagar
  const apagar = async () => {
    if (snoozeRef.current) clearTimeout(snoozeRef.current);
    setAlarmaDisparando(null);
    setSnoozeActivo(false);
    await silenciar();
  };

  const snooze = async () => {
    const alarma = alarmaDisparando;
    setSnoozeActivo(true);
    snoozeRef.current = setTimeout(() => {
      if (alarma) disparar(alarma);
    }, SNOOZE_MINUTOS * 60 * 1000);
    await silenciar();
  };

  const cancelarSnooze = async () => {
    if (snoozeRef.current) clearTimeout(snoozeRef.current);
    setSnoozeActivo(false);
    setAlarmaDisparando(null);
  };

  const formatHora = (h: number, m: number) =>
    `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;

  const tiempoHasta = ({ hora, minuto, repeticion: r }: Alarma) => {
    const now = new Date();
    const target = new Date();
    target.setHours(hora, minuto, 0, 0);
    const finde = () => target.getDay() === 0 || target.getDay() === 6;
    while (target <= now || (r === 'lunes-viernes' && finde()) || (r === 'fines-semana' && !finde())) {
      target.setDate(target.getDate() + 1);
    }
    const diff = Math.round((target.getTime() - now.getTime()) / 60000);
    const hrs = Math.floor(diff / 60);
    const min = diff % 60;
    if (hrs >= 24) return `en ${Math.floor(hrs / 24)}d ${hrs % 24}h`;
    if (hrs > 0) return `en ${hrs}h ${min}min`;
    return `en ${min} min`;
  };

  const labelRepeticion = (r: Alarma['repeticion']) =>
    REPETICIONES.find(x => x.key === r)?.label ?? '';

  return (
    <View style={styles.container}>
      {/* Hora actual */}
      <Text style={styles.horaActual}>{horas}:{minutos}</Text>

      <TouchableOpacity
        style={styles.btnAgregar}
        onPress={() => { setHoraSelec(7); setMinSelec(0); setModalVisible(true); }}
      >
        <Text style={styles.btnAgregarText}>＋  Nueva alarma</Text>
      </TouchableOpacity>

      <ScrollView style={styles.lista} contentContainerStyle={{ gap: 12, paddingBottom: 40 }}>
        {alarmas.length === 0 && (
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
                  <Text style={styles.alarmaEn}>{tiempoHasta(a)}</Text>
                )}
              </View>
              <Text style={styles.alarmaLabel}>{a.label}</Text>
              <Text style={styles.alarmaMetadata}>
                {a.sonidoLabel} · {labelRepeticion(a.repeticion)}
              </Text>
            </View>
            <View style={styles.alarmaAcciones}>
              <TouchableOpacity
                style={[styles.toggleBtn, a.activa && styles.toggleBtnActivo]}
                onPress={() => toggleAlarma(a.id)}
              >
                <Text style={[styles.toggleBtnText, a.activa && styles.toggleBtnTextActivo]}>
                  {a.activa ? 'ON' : 'OFF'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => eliminarAlarma(a.id)}>
                <Text style={styles.eliminarBtn}>🗑</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Modal nueva alarma */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitulo}>⏰ Nueva alarma</Text>

              {/* Selector hora */}
              <View style={styles.selectorRow}>
                <View style={styles.selectorCol}>
                  <TouchableOpacity onPress={() => setHoraSelec(h => (h + 1) % 24)}>
                    <Text style={styles.selectorArrow}>▲</Text>
                  </TouchableOpacity>
                  <Text style={styles.selectorValor}>{horaSelec.toString().padStart(2, '0')}</Text>
                  <TouchableOpacity onPress={() => setHoraSelec(h => (h - 1 + 24) % 24)}>
                    <Text style={styles.selectorArrow}>▼</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.selectorDos}>:</Text>
                <View style={styles.selectorCol}>
                  <TouchableOpacity onPress={() => setMinSelec(m => (m + 5) % 60)}>
                    <Text style={styles.selectorArrow}>▲</Text>
                  </TouchableOpacity>
                  <Text style={styles.selectorValor}>{minSelec.toString().padStart(2, '0')}</Text>
                  <TouchableOpacity onPress={() => setMinSelec(m => (m - 5 + 60) % 60)}>
                    <Text style={styles.selectorArrow}>▼</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Etiqueta */}
              <Text style={styles.secLabel}>Etiqueta</Text>
              <View style={styles.labelsRapidos}>
                {LABELS_RAPIDOS.map(lbl => (
                  <TouchableOpacity
                    key={lbl}
                    style={[styles.labelChip, labelInput === lbl && styles.labelChipActivo]}
                    onPress={() => setLabelInput(lbl)}
                  >
                    <Text style={[styles.labelChipText, labelInput === lbl && styles.labelChipTextActivo]}>
                      {lbl}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.labelInput}
                value={labelInput}
                onChangeText={setLabelInput}
                placeholder="O escribí tu propia etiqueta..."
                placeholderTextColor="#ffffff33"
                maxLength={30}
              />

              {/* Repetición */}
              <Text style={styles.secLabel}>Repetición</Text>
              <View style={styles.repeticionRow}>
                {REPETICIONES.map(r => (
                  <TouchableOpacity
                    key={r.key}
                    style={[styles.repBtn, repeticion === r.key && styles.repBtnActivo]}
                    onPress={() => setRepeticion(r.key)}
                  >
                    <Text style={[styles.repBtnText, repeticion === r.key && styles.repBtnTextActivo]}>
                      {r.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Sonido */}
              <Text style={styles.secLabel}>Sonido</Text>
              <View style={styles.sonidosRow}>
                {SONIDOS.map((s, i) => (
                  <TouchableOpacity
                    key={i}
                    style={[styles.sonidoBtn, sonidoIdx === i && styles.sonidoBtnActivo]}
                    onPress={() => setSonidoIdx(i)}
                  >
                    <Text style={[styles.sonidoBtnText, sonidoIdx === i && styles.sonidoBtnTextActivo]}>
                      {s.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.modalBotones}>
                <TouchableOpacity
                  style={styles.modalBtnCancelar}
                  onPress={() => { setModalVisible(false); setLabelInput(''); }}
                >
                  <Text style={styles.modalBtnCancelarText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalBtnGuardar} onPress={agregarAlarma}>
                  <Text style={styles.modalBtnGuardarText}>Guardar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Alarma sonando */}
      <Modal visible={!!alarmaDisparando} animationType="fade" statusBarTranslucent>
        <View style={styles.alarmaDisparando}>
          {!snoozeActivo ? (
            <>
              <Animated.Text style={[styles.alarmaDisparandoEmoji, { transform: [{ scale: pulseAnim }] }]}>
                ⏰
              </Animated.Text>
              <Text style={styles.alarmaDisparandoHora}>
                {alarmaDisparando ? formatHora(alarmaDisparando.hora, alarmaDisparando.minuto) : ''}
              </Text>
              <Text style={styles.alarmaDisparandoLabel}>
                {alarmaDisparando?.label || '¡Es la hora!'}
              </Text>
              <View style={styles.alarmaButtons}>
                <TouchableOpacity style={styles.snoozeBtn} onPress={snooze}>
                  <Text style={styles.snoozeBtnText}>😴 Snooze {SNOOZE_MINUTOS} min</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.apagarBtn} onPress={apagar}>
                  <Text style={styles.apagarBtnText}>Apagar</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.snoozeEmoji}>😴</Text>
              <Text style={styles.snoozeTexto}>Snooze activado</Text>
              <Text style={styles.snoozeSub}>Suena en {SNOOZE_MINUTOS} minutos</Text>
              <TouchableOpacity style={styles.cancelarSnoozeBtn} onPress={cancelarSnooze}>
                <Text style={styles.cancelarSnoozeBtnText}>Cancelar snooze</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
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
  vacioTexto: { color: '#ffffff44', fontSize: 20 },
  vacioSub: { color: '#ffffff22', fontSize: 14, marginTop: 8 },
  alarmaCard: {
    backgroundColor: '#ffffff0d', borderRadius: 16, padding: 20,
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#ffffff11',
  },
  alarmaCardInactiva: { opacity: 0.4 },
  alarmaInfo: { flex: 1 },
  alarmaHoraRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  alarmaHora: { fontSize: 48, fontWeight: '200', color: '#fff', letterSpacing: 2 },
  alarmaHoraInactiva: { color: '#ffffff66' },
  alarmaEn: { color: '#4FC3F7', fontSize: 13 },
  alarmaLabel: { color: '#ffffffcc', fontSize: 16, marginTop: 4, fontWeight: '500' },
  alarmaMetadata: { color: '#ffffff44', fontSize: 12, marginTop: 3 },
  alarmaAcciones: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  toggleBtn: {
    paddingHorizontal: 16, paddingVertical: 10,
    backgroundColor: '#ffffff11', borderRadius: 24,
    borderWidth: 1, borderColor: '#ffffff22',
  },
  toggleBtnActivo: { backgroundColor: '#4FC3F722', borderColor: '#4FC3F7' },
  toggleBtnText: { color: '#ffffff66', fontWeight: '700', fontSize: 14 },
  toggleBtnTextActivo: { color: '#4FC3F7' },
  eliminarBtn: { fontSize: 24 },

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

  secLabel: { color: '#ffffff55', fontSize: 12, letterSpacing: 1, marginBottom: 10, marginTop: 4, textTransform: 'uppercase' },
  labelsRapidos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  labelChip: {
    paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: '#ffffff0d', borderRadius: 20,
    borderWidth: 1, borderColor: '#ffffff1a',
  },
  labelChipActivo: { backgroundColor: '#4FC3F722', borderColor: '#4FC3F7' },
  labelChipText: { color: '#ffffff88', fontSize: 13 },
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
  repBtnText: { color: '#ffffff66', fontSize: 13 },
  repBtnTextActivo: { color: '#4FC3F7', fontWeight: '600' },

  sonidosRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  sonidoBtn: {
    flex: 1, paddingVertical: 12,
    backgroundColor: '#ffffff0d', borderRadius: 12,
    alignItems: 'center', borderWidth: 1, borderColor: '#ffffff1a',
  },
  sonidoBtnActivo: { backgroundColor: '#4FC3F722', borderColor: '#4FC3F7' },
  sonidoBtnText: { color: '#ffffff66', fontSize: 13 },
  sonidoBtnTextActivo: { color: '#4FC3F7' },

  modalBotones: { flexDirection: 'row', gap: 12 },
  modalBtnCancelar: {
    flex: 1, paddingVertical: 16, borderRadius: 12,
    backgroundColor: '#ffffff0d', alignItems: 'center',
    borderWidth: 1, borderColor: '#ffffff1a',
  },
  modalBtnCancelarText: { color: '#ffffff66', fontSize: 16 },
  modalBtnGuardar: {
    flex: 1, paddingVertical: 16, borderRadius: 12,
    backgroundColor: '#4FC3F7', alignItems: 'center',
  },
  modalBtnGuardarText: { color: '#000', fontWeight: '700', fontSize: 16 },

  alarmaDisparando: {
    flex: 1, backgroundColor: '#050510',
    alignItems: 'center', justifyContent: 'center', gap: 16, padding: 40,
  },
  alarmaDisparandoEmoji: { fontSize: 100 },
  alarmaDisparandoHora: { fontSize: 88, fontWeight: '100', color: '#fff', letterSpacing: 6 },
  alarmaDisparandoLabel: { fontSize: 26, color: '#4FC3F7', fontWeight: '300', textAlign: 'center' },
  alarmaButtons: { gap: 16, width: '100%', marginTop: 20 },
  snoozeBtn: {
    paddingVertical: 18, borderRadius: 50, alignItems: 'center',
    backgroundColor: '#ffffff11', borderWidth: 1, borderColor: '#ffffff33',
  },
  snoozeBtnText: { color: '#ffffff88', fontSize: 20 },
  apagarBtn: {
    paddingVertical: 20, borderRadius: 50, alignItems: 'center',
    backgroundColor: '#4FC3F7',
  },
  apagarBtnText: { color: '#000', fontSize: 24, fontWeight: '700' },

  snoozeEmoji: { fontSize: 80, marginBottom: 8 },
  snoozeTexto: { fontSize: 36, color: '#fff', fontWeight: '200' },
  snoozeSub: { fontSize: 20, color: '#ffffff66' },
  cancelarSnoozeBtn: {
    marginTop: 40, paddingHorizontal: 40, paddingVertical: 16,
    backgroundColor: '#ffffff11', borderRadius: 40,
    borderWidth: 1, borderColor: '#ffffff33',
  },
  cancelarSnoozeBtnText: { color: '#ffffff88', fontSize: 18 },
});
