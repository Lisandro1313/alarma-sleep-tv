import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import SleepScreen from './src/screens/SleepScreen';
import AlarmaScreen from './src/screens/AlarmaScreen';

const Tab = createBottomTabNavigator();

export default function App() {
  useKeepAwake(); // con la pantalla apagada las alarmas no sonarían

  return (
    <NavigationContainer>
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
          tabBarInactiveTintColor: '#ffffff33',
          tabBarIconStyle: { height: 26 },
          tabBarLabelStyle: { fontSize: 14, fontWeight: '500' },
        }}
      >
        <Tab.Screen
          name="Sleep"
          component={SleepScreen}
          options={{
            title: 'Sleep Timer',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 26, color }}>🌙</Text>,
          }}
        />
        <Tab.Screen
          name="Alarma"
          component={AlarmaScreen}
          options={{
            title: 'Alarma',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 26, color }}>⏰</Text>,
          }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
