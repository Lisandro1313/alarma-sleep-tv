import { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, Modal, Animated, ScrollView,
} from 'react-native';
import { Audio } from 'expo-av';
import Boton from '../components/Boton';
import { useReloj } from '../hooks/useReloj';
import { formatTiempo, segundosRestantes } from '../logica/tiempo';

const OPCIONES_SLEEP = [
  { label: '15 min', segundos: 15 * 60 },
  { label: '30 min', segundos: 30 * 60 },
  { label: '45 min', segundos: 45 * 60 },
  { label: '1 hora', segundos: 60 * 60 },
  { label: '1:30 hs', segundos: 90 * 60 },
  { label: '2 horas', segundos: 120 * 60 },
];

const SONIDOS_AMBIENTE = [
  { id: 'lluvia', label: 'Lluvia', emoji: '🌧️', archivo: require('../../assets/sonidos/lluvia.wav') },
  { id: 'oceano', label: 'Océano', emoji: '🌊', archivo: require('../../assets/sonidos/oceano.wav') },
  { id: 'bosque', label: 'Bosque', emoji: '🌿', archivo: require('../../assets/sonidos/bosque.wav') },
  { id: 'fuego', label: 'Chimenea', emoji: '🔥', archivo: require('../../assets/sonidos/chimenea.wav') },
  { id: 'viento', label: 'Viento', emoji: '💨', archivo: require('../../assets/sonidos/viento.wav') },
  { id: 'blanco', label: 'Ruido blanco', emoji: '📻', archivo: require('../../assets/sonidos/blanco.wav') },
];

type Props = { alarmaSonando: boolean };

export default function SleepScreen({ alarmaSonando }: Props) {
  const { horas, minutos, segundos, fecha } = useReloj();
  const [tiempoRestante, setTiempoRestante] = useState<number | null>(null);
  const [activo, setActivo] = useState(false);
  const [mostrarPantallaOscura, setMostrarPantallaOscura] = useState(false);
  const [errorSonido, setErrorSonido] = useState(false);
  const [sonidoActivo, setSonidoActivo] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const ambienteRef = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      // En segundo plano el temporizador se frena: si el sonido siguiera, no se apagaría nunca
      staysActiveInBackground: false,
      playsInSilentModeIOS: true,
    }).catch(() => {});
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      ambienteRef.current?.unloadAsync();
    };
  }, []);

  // Cada pedido lleva un número: si tocan dos sonidos seguidos, solo queda el último
  const pedidoRef = useRef(0);

  const detenerAmbiente = () => {
    pedidoRef.current++;
    ambienteRef.current?.unloadAsync().catch(() => {});
    ambienteRef.current = null;
    setSonidoActivo(null);
  };

  const reproducirAmbiente = async (sonido: typeof SONIDOS_AMBIENTE[number]) => {
    const estabaSonando = sonidoActivo === sonido.id;
    detenerAmbiente();
    if (estabaSonando) return;

    const pedido = pedidoRef.current;
    setErrorSonido(false);
    setSonidoActivo(sonido.id);
    try {
      const { sound } = await Audio.Sound.createAsync(
        sonido.archivo,
        { shouldPlay: true, isLooping: true, volume: 0.5 }
      );
      if (pedido === pedidoRef.current) ambienteRef.current = sound;
      else sound.unloadAsync();
    } catch {
      if (pedido !== pedidoRef.current) return;
      setSonidoActivo(null);
      setErrorSonido(true);
    }
  };

  const iniciarSleep = (seg: number) => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    const fin = Date.now() + seg * 1000;
    setTiempoRestante(seg);
    setActivo(true);
    intervalRef.current = setInterval(() => {
      const resta = segundosRestantes(fin, Date.now());
      if (resta > 0) {
        setTiempoRestante(resta);
      } else {
        cancelarSleep();
        activarPantallaOscura();
      }
    }, 1000);
  };

  const cancelarSleep = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setTiempoRestante(null);
    setActivo(false);
  };

  const activarPantallaOscura = () => {
    detenerAmbiente();
    setMostrarPantallaOscura(true);
    Animated.timing(fadeAnim, { toValue: 1, duration: 3000, useNativeDriver: true }).start();
  };

  const cerrarPantallaOscura = () => {
    setMostrarPantallaOscura(false);
    fadeAnim.setValue(0);
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* Reloj principal */}
      <Text style={styles.relojGrande}>{horas}:{minutos}</Text>
      <Text style={styles.segundosText}>{segundos}</Text>
      <Text style={styles.fecha}>{fecha}</Text>

      <View style={styles.divider} />

      {/* Sonidos ambiente */}
      <Text style={styles.titulo}>🎵 Sonido ambiente</Text>
      <Text style={styles.subtitulo}>Elegí un sonido relajante</Text>
      <View style={styles.sonidosGrid}>
        {SONIDOS_AMBIENTE.map(s => (
          <Boton
            key={s.id}
            style={[styles.sonidoBtn, sonidoActivo === s.id && styles.sonidoBtnActivo]}
            onPress={() => reproducirAmbiente(s)}
            aria-pressed={sonidoActivo === s.id}
            accessibilityState={{ selected: sonidoActivo === s.id }}
          >
            <Text style={styles.sonidoEmoji}>{s.emoji}</Text>
            <Text style={[styles.sonidoLabel, sonidoActivo === s.id && styles.sonidoLabelActivo]}>
              {s.label}
            </Text>
            {sonidoActivo === s.id && (
              <View style={styles.sonidoActivoIndicator} />
            )}
          </Boton>
        ))}
      </View>

      {errorSonido && (
        <Text style={styles.error} accessibilityRole="alert">No se pudo reproducir el sonido.</Text>
      )}

      <View style={styles.divider} />

      {/* Sleep timer */}
      <Text style={styles.titulo}>Temporizador</Text>
      <Text style={styles.subtitulo}>
        Al terminar corta el sonido y deja la pantalla en negro. La tele la apagás vos.
      </Text>

      {!activo ? (
        <View style={styles.opcionesGrid}>
          {OPCIONES_SLEEP.map(op => (
            <Boton
              key={op.segundos}
              style={styles.opcionBtn}
              onPress={() => iniciarSleep(op.segundos)}
            >
              <Text style={styles.opcionTexto}>{op.label}</Text>
            </Boton>
          ))}
        </View>
      ) : (
        <View style={styles.cuentaRegresivaContainer}>
          <Text style={styles.cuentaRegreLabel}>Falta</Text>
          <Text style={styles.cuentaRegresiva}>
            {tiempoRestante !== null ? formatTiempo(tiempoRestante) : '--:--'}
          </Text>
          <Boton style={styles.cancelarBtn} onPress={cancelarSleep}>
            <Text style={styles.cancelarText}>✕  Cancelar</Text>
          </Boton>
        </View>
      )}

      {/* Pantalla oscura */}
      <Modal
        visible={mostrarPantallaOscura && !alarmaSonando} // la alarma necesita el lugar
        animationType="none"
        statusBarTranslucent
        supportedOrientations={['landscape', 'portrait']}
        onRequestClose={cerrarPantallaOscura}
      >
        <Animated.View style={[styles.pantallaOscura, { opacity: fadeAnim }]}>
          <Text style={styles.pantallaOscuraTitulo}>🌙</Text>
          <Text style={styles.pantallaOscuraTexto}>Hora de dormir</Text>
          <Text style={styles.pantallaOscuraSub}>Apagá la televisión</Text>
          <Boton
            style={styles.pantallaOscuraBtn}
            onPress={cerrarPantallaOscura}
          >
            <Text style={styles.pantallaOscuraBtnText}>Continuar viendo</Text>
          </Boton>
        </Animated.View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: '#050510' },
  container: { alignItems: 'center', justifyContent: 'center', padding: 40, paddingBottom: 60 },
  relojGrande: { fontSize: 110, fontWeight: '100', color: '#ffffff', letterSpacing: 8, lineHeight: 120 },
  segundosText: { fontSize: 36, color: '#ffffffaa', marginTop: -10 },
  fecha: { fontSize: 22, color: '#ffffffaa', marginTop: 8, textAlign: 'center' },
  divider: { width: 80, height: 1, backgroundColor: '#ffffff22', marginVertical: 32 },
  titulo: { fontSize: 28, color: '#fff', fontWeight: '300', marginBottom: 8 },
  subtitulo: { fontSize: 16, color: '#ffffffaa', marginBottom: 24, textAlign: 'center' },
  error: { color: '#FF8A80', fontSize: 15, marginTop: 16 },

  sonidosGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, maxWidth: 500 },
  sonidoBtn: {
    width: 110, paddingVertical: 20, backgroundColor: '#ffffff0d',
    borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: '#ffffff1a',
  },
  sonidoBtnActivo: { backgroundColor: '#4FC3F722', borderColor: '#4FC3F7' },
  sonidoEmoji: { fontSize: 32, marginBottom: 6 },
  sonidoLabel: { color: '#ffffffaa', fontSize: 14 },
  sonidoLabelActivo: { color: '#4FC3F7', fontWeight: '700' },
  sonidoActivoIndicator: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: '#4FC3F7', marginTop: 6,
  },

  opcionesGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16, maxWidth: 600 },
  opcionBtn: {
    width: 150, paddingVertical: 24, backgroundColor: '#ffffff11',
    borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: '#ffffff22',
  },
  opcionTexto: { color: '#fff', fontSize: 22, fontWeight: '300' },
  cuentaRegresivaContainer: { alignItems: 'center' },
  cuentaRegreLabel: { fontSize: 22, color: '#ffffffaa', marginBottom: 8 },
  cuentaRegresiva: { fontSize: 80, fontWeight: '100', color: '#4FC3F7', letterSpacing: 4 },
  cancelarBtn: {
    marginTop: 32, paddingHorizontal: 40, paddingVertical: 16,
    backgroundColor: '#ffffff11', borderRadius: 40, borderWidth: 1, borderColor: '#ffffff33',
  },
  cancelarText: { color: '#ffffffaa', fontSize: 20 },
  pantallaOscura: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  pantallaOscuraTitulo: { fontSize: 80, marginBottom: 16 },
  pantallaOscuraTexto: { fontSize: 52, color: '#ffffff', fontWeight: '100', marginBottom: 12 },
  pantallaOscuraSub: { fontSize: 28, color: '#ffffffaa', marginBottom: 60 },
  pantallaOscuraBtn: {
    paddingHorizontal: 40, paddingVertical: 16,
    backgroundColor: '#ffffff11', borderRadius: 40, borderWidth: 1, borderColor: '#ffffff22',
  },
  pantallaOscuraBtnText: { color: '#ffffffaa', fontSize: 20 },
});
