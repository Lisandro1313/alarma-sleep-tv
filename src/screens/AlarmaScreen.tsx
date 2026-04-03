import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, Modal, Animated,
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
}

const SONIDOS = [
  { label: '🔔 Clásica', uri: 'https://assets.mixkit.co/sfx/preview/mixkit-classic-alarm-995.mp3' },
  { label: '🎵 Suave', uri: 'https://assets.mixkit.co/sfx/preview/mixkit-morning-clock-alarm-1003.mp3' },
  { label: '📣 Fuerte', uri: 'https://assets.mixkit.co/sfx/preview/mixkit-alarm-digital-clock-beep-989.mp3' },
];

export default function AlarmaScreen() {
  const { ahora, horas, minutos } = useReloj();
  const [alarmas, setAlarmas] = useState<Alarma[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [horaSelec, setHoraSelec] = useState(7);
  const [minSelec, setMinSelec] = useState(0);
  const [sonidoIdx, setSonidoIdx] = useState(0);
  const [alarmaDisparando, setAlarmaDisparando] = useState<Alarma | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    AsyncStorage.getItem('alarmas').then(raw => {
      if (raw) setAlarmas(JSON.parse(raw));
    });
  }, []);

  // Revisar alarmas cada segundo
  useEffect(() => {
    const activas = alarmas.filter(a => a.activa);
    for (const a of activas) {
      if (a.hora === ahora.getHours() && a.minuto === ahora.getMinutes() && ahora.getSeconds() === 0) {
        disparar(a);
      }
    }
  }, [ahora]);

  const guardar = async (nuevas: Alarma[]) => {
    setAlarmas(nuevas);
    await AsyncStorage.setItem('alarmas', JSON.stringify(nuevas));
  };

  const agregarAlarma = async () => {
    const nueva: Alarma = {
      id: Date.now().toString(),
      hora: horaSelec,
      minuto: minSelec,
      activa: true,
      label: SONIDOS[sonidoIdx].label,
    };
    await guardar([...alarmas, nueva]);
    setModalVisible(false);
  };

  const toggleAlarma = async (id: string) => {
    await guardar(alarmas.map(a => a.id === id ? { ...a, activa: !a.activa } : a));
  };

  const eliminarAlarma = async (id: string) => {
    await guardar(alarmas.filter(a => a.id !== id));
  };

  const disparar = async (alarma: Alarma) => {
    setAlarmaDisparando(alarma);
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.1, duration: 400, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
      ])
    ).start();
    try {
      const { sound } = await Audio.Sound.createAsync(
        { uri: SONIDOS[sonidoIdx].uri },
        { shouldPlay: true, isLooping: true, volume: 1 }
      );
      soundRef.current = sound;
    } catch {}
  };

  const apagar = async () => {
    pulseAnim.stopAnimation();
    pulseAnim.setValue(1);
    await soundRef.current?.stopAsync();
    await soundRef.current?.unloadAsync();
    setAlarmaDisparando(null);
  };

  const formatHora = (h: number, m: number) =>
    `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;

  const tiempoHasta = (h: number, m: number) => {
    const ahora = new Date();
    const target = new Date();
    target.setHours(h, m, 0, 0);
    if (target <= ahora) target.setDate(target.getDate() + 1);
    const diff = Math.round((target.getTime() - ahora.getTime()) / 60000);
    const hrs = Math.floor(diff / 60);
    const min = diff % 60;
    if (hrs > 0) return `en ${hrs}h ${min}min`;
    return `en ${min} minutos`;
  };

  return (
    <View style={styles.container}>
      {/* Hora actual */}
      <Text style={styles.horaActual}>{horas}:{minutos}</Text>

      <TouchableOpacity style={styles.btnAgregar} onPress={() => setModalVisible(true)}>
        <Text style={styles.btnAgregarText}>＋  Nueva alarma</Text>
      </TouchableOpacity>

      <ScrollView style={styles.lista} contentContainerStyle={{ gap: 12, paddingBottom: 40 }}>
        {alarmas.length === 0 && (
          <View style={styles.vacio}>
            <Text style={styles.vacioEmoji}>⏰</Text>
            <Text style={styles.vacioTexto}>No hay alarmas configuradas</Text>
          </View>
        )}
        {alarmas.map(a => (
          <View key={a.id} style={[styles.alarmaCard, !a.activa && styles.alarmaCardInactiva]}>
            <View style={styles.alarmaInfo}>
              <Text style={[styles.alarmaHora, !a.activa && styles.alarmaHoraInactiva]}>
                {formatHora(a.hora, a.minuto)}
              </Text>
              {a.activa && (
                <Text style={styles.alarmaEn}>{tiempoHasta(a.hora, a.minuto)}</Text>
              )}
              <Text style={styles.alarmaSonido}>{a.label}</Text>
            </View>
            <View style={styles.alarmaAcciones}>
              <TouchableOpacity
                style={[styles.toggleBtn, a.activa && styles.toggleBtnActivo]}
                onPress={() => toggleAlarma(a.id)}
              >
                <Text style={styles.toggleBtnText}>{a.activa ? 'ON' : 'OFF'}</Text>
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
          <View style={styles.modalCard}>
            <Text style={styles.modalTitulo}>Nueva alarma</Text>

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

            {/* Sonido */}
            <Text style={styles.sonidoLabel}>Sonido:</Text>
            <View style={styles.sonidosRow}>
              {SONIDOS.map((s, i) => (
                <TouchableOpacity
                  key={i}
                  style={[styles.sonidoBtn, sonidoIdx === i && styles.sonidoBtnActivo]}
                  onPress={() => setSonidoIdx(i)}
                >
                  <Text style={styles.sonidoBtnText}>{s.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalBotones}>
              <TouchableOpacity style={styles.modalBtnCancelar} onPress={() => setModalVisible(false)}>
                <Text style={styles.modalBtnCancelarText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnGuardar} onPress={agregarAlarma}>
                <Text style={styles.modalBtnGuardarText}>Guardar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Alarma sonando */}
      <Modal visible={!!alarmaDisparando} animationType="fade" statusBarTranslucent>
        <View style={styles.alarmaDisparando}>
          <Animated.Text style={[styles.alarmaDisparandoEmoji, { transform: [{ scale: pulseAnim }] }]}>
            ⏰
          </Animated.Text>
          <Text style={styles.alarmaDisparandoHora}>
            {alarmaDisparando ? formatHora(alarmaDisparando.hora, alarmaDisparando.minuto) : ''}
          </Text>
          <Text style={styles.alarmaDisparandoLabel}>¡Es la hora!</Text>
          <TouchableOpacity style={styles.apagarBtn} onPress={apagar}>
            <Text style={styles.apagarBtnText}>Apagar</Text>
          </TouchableOpacity>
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
    borderWidth: 1, borderColor: '#ffffff22', marginBottom: 24,
  },
  btnAgregarText: { color: '#4FC3F7', fontSize: 22, fontWeight: '300' },
  lista: { flex: 1 },
  vacio: { alignItems: 'center', paddingVertical: 60 },
  vacioEmoji: { fontSize: 60, marginBottom: 16 },
  vacioTexto: { color: '#ffffff44', fontSize: 18 },
  alarmaCard: {
    backgroundColor: '#ffffff0d', borderRadius: 16, padding: 20,
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#ffffff11',
  },
  alarmaCardInactiva: { opacity: 0.4 },
  alarmaInfo: { flex: 1 },
  alarmaHora: { fontSize: 48, fontWeight: '200', color: '#fff', letterSpacing: 2 },
  alarmaHoraInactiva: { color: '#ffffff66' },
  alarmaEn: { color: '#4FC3F7', fontSize: 14, marginTop: 2 },
  alarmaSonido: { color: '#ffffff44', fontSize: 14, marginTop: 4 },
  alarmaAcciones: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  toggleBtn: {
    paddingHorizontal: 18, paddingVertical: 10,
    backgroundColor: '#ffffff11', borderRadius: 24,
  },
  toggleBtnActivo: { backgroundColor: '#4FC3F7' },
  toggleBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  eliminarBtn: { fontSize: 24 },
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.8)',
    alignItems: 'center', justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: '#161b22', borderRadius: 24,
    padding: 32, width: '85%', maxWidth: 460,
  },
  modalTitulo: {
    color: '#fff', fontSize: 24, fontWeight: '600',
    marginBottom: 28, textAlign: 'center',
  },
  selectorRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 12, marginBottom: 28,
  },
  selectorCol: { alignItems: 'center', gap: 8 },
  selectorArrow: { color: '#4FC3F7', fontSize: 28, padding: 8 },
  selectorValor: { fontSize: 56, fontWeight: '200', color: '#fff', minWidth: 80, textAlign: 'center' },
  selectorDos: { fontSize: 56, fontWeight: '200', color: '#fff', marginTop: -8 },
  sonidoLabel: { color: '#ffffff66', fontSize: 14, marginBottom: 10 },
  sonidosRow: { flexDirection: 'row', gap: 8, marginBottom: 28 },
  sonidoBtn: {
    flex: 1, paddingVertical: 12,
    backgroundColor: '#ffffff11', borderRadius: 12, alignItems: 'center',
  },
  sonidoBtnActivo: { backgroundColor: '#4FC3F7' },
  sonidoBtnText: { color: '#fff', fontSize: 13 },
  modalBotones: { flexDirection: 'row', gap: 12 },
  modalBtnCancelar: {
    flex: 1, paddingVertical: 16, borderRadius: 12,
    backgroundColor: '#ffffff11', alignItems: 'center',
  },
  modalBtnCancelarText: { color: '#ffffff66', fontSize: 16 },
  modalBtnGuardar: {
    flex: 1, paddingVertical: 16, borderRadius: 12,
    backgroundColor: '#4FC3F7', alignItems: 'center',
  },
  modalBtnGuardarText: { color: '#000', fontWeight: '700', fontSize: 16 },
  alarmaDisparando: {
    flex: 1, backgroundColor: '#050510',
    alignItems: 'center', justifyContent: 'center', gap: 16,
  },
  alarmaDisparandoEmoji: { fontSize: 100 },
  alarmaDisparandoHora: {
    fontSize: 96, fontWeight: '100', color: '#fff', letterSpacing: 6,
  },
  alarmaDisparandoLabel: { fontSize: 32, color: '#ffffff66' },
  apagarBtn: {
    marginTop: 40, paddingHorizontal: 60, paddingVertical: 20,
    backgroundColor: '#4FC3F7', borderRadius: 50,
  },
  apagarBtnText: { color: '#000', fontSize: 24, fontWeight: '700' },
});
