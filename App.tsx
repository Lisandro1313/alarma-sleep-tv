import { useState } from 'react';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import SleepScreen from './src/screens/SleepScreen';
import AlarmaScreen from './src/screens/AlarmaScreen';

const Tab = createBottomTabNavigator();

export default function App() {
  useKeepAwake(); // con la pantalla apagada las alarmas no sonarían
  const [alarmaSonando, setAlarmaSonando] = useState(false);

  return (
    <NavigationContainer theme={DarkTheme}>
      <StatusBar style="light" hidden />
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          lazy: false, // las alarmas tienen que funcionar sin abrir su pestaña
          tabBarStyle: {
            backgroundColor: '#0a0a1a',
            borderTopColor: '#ffffff11',
          },
          tabBarActiveTintColor: '#4FC3F7',
          tabBarInactiveTintColor: '#ffffffaa',
          tabBarIconStyle: { height: 24 },
          tabBarLabelStyle: { fontSize: 14, fontWeight: '500' },
        }}
      >
        <Tab.Screen
          name="Sleep"
          options={{
            title: 'Dormir',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>🌙</Text>,
          }}
        >
          {() => <SleepScreen alarmaSonando={alarmaSonando} />}
        </Tab.Screen>
        <Tab.Screen
          name="Alarma"
          options={{
            title: 'Alarma',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>⏰</Text>,
          }}
        >
          {() => <AlarmaScreen onSonando={setAlarmaSonando} />}
        </Tab.Screen>
      </Tab.Navigator>
    </NavigationContainer>
  );
}
