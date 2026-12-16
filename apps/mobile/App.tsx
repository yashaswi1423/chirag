import React from 'react';
import { View, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth }         from './src/context/AuthContext';
import { LanguageProvider }              from './src/context/LanguageContext';
import type { RootStackParamList }       from './src/types/navigation';

import LoginScreen                from './src/screens/LoginScreen';
import DashboardScreen            from './src/screens/DashboardScreen';
import CollectionScreen           from './src/screens/CollectionScreen';
import ProcessingScreen           from './src/screens/ProcessingScreen';
import QCScreen                   from './src/screens/QCScreen';
import PackagingScreen            from './src/screens/PackagingScreen';
import QueueScreen                from './src/screens/QueueScreen';
import BatchDetailScreen          from './src/screens/BatchDetailScreen';
import MyBatchesScreen            from './src/screens/MyBatchesScreen';
import SustainabilityWalletScreen from './src/screens/SustainabilityWalletScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

function Navigation() {
  const { isLoggedIn } = useAuth();
  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle:      { backgroundColor: '#1a7a4a' },
          headerTintColor:  '#fff',
          headerTitleStyle: { fontWeight: 'bold' },
        }}
      >
        {!isLoggedIn ? (
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        ) : (
          <>
            <Stack.Screen name="Dashboard"            component={DashboardScreen}            options={{ title: 'AyuVerify', headerBackVisible: false }} />
            <Stack.Screen name="Collection"           component={CollectionScreen}           options={{ title: '🌾 Log New Harvest' }} />
            <Stack.Screen name="MyBatches"            component={MyBatchesScreen}            options={{ title: '📦 My Batches' }} />
            <Stack.Screen name="SustainabilityWallet" component={SustainabilityWalletScreen} options={{ title: '🌿 Sustainability Wallet' }} />
            <Stack.Screen name="Processing"           component={ProcessingScreen}           options={{ title: 'Processing Event' }} />
            <Stack.Screen name="QC"                   component={QCScreen}                   options={{ title: 'QC Testing Event' }} />
            <Stack.Screen name="Packaging"            component={PackagingScreen}            options={{ title: 'Packaging Event' }} />
            <Stack.Screen name="Queue"                component={QueueScreen}                options={{ title: '📶 Offline Queue' }} />
            <Stack.Screen name="BatchDetail"          component={BatchDetailScreen}          options={{ title: '🔍 Batch Lookup' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <AuthProvider>
          <View style={{ backgroundColor: '#ff9800', paddingVertical: 5 }}>
            <Text style={{ color: '#fff', textAlign: 'center', fontSize: 11, fontWeight: '700' }}>
              📱 EXPO GO — Memory-only storage  •  Full features in native APK
            </Text>
          </View>
          <StatusBar style="light" />
          <Navigation />
        </AuthProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
