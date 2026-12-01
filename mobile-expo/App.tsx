import { useEffect, useCallback } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts as useSpaceGrotesk,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
} from '@expo-google-fonts/space-grotesk';
import { useFonts as useInter, Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { useFonts as useIbmPlexMono, IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono';
import './src/i18n';
import { loadStoredLanguage } from './src/lib/language';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { useTheme } from './src/theme';
import PhoneEntryScreen from './src/screens/PhoneEntryScreen';
import OtpVerifyScreen from './src/screens/OtpVerifyScreen';
import ScanReferralScreen from './src/screens/ScanReferralScreen';
import AppTabs from './src/navigation/AppTabs';
import { ComplaintFab } from './src/components/ComplaintFab';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { OfflineBanner } from './src/components/OfflineBanner';

export type RootStackParamList = {
  PhoneEntry: { ref?: string } | undefined;
  ScanReferral: undefined;
  OtpVerify: {
    phone: string;
    debugCode: string | null;
    /** Seconds before a resend is accepted, so the countdown starts already running. */
    resendIn?: number;
    /** Which channel delivered it — whatsapp, sms or log. */
    channel?: string;
  };
};

// A scanned agent QR (recruitment://register?ref=TOKEN) opens PhoneEntry with
// `ref` as a route param — React Navigation maps query params onto route
// params automatically for a matched path.
const linking = {
  prefixes: ['recruitment://'],
  config: {
    screens: {
      PhoneEntry: 'register',
    },
  },
};

const AuthStack = createNativeStackNavigator<RootStackParamList>();
const AppStack = createNativeStackNavigator();
const queryClient = new QueryClient();

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { user, isLoading } = useAuth();
  const theme = useTheme();

  const navTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: theme.paper,
      card: theme.card,
      text: theme.ink,
      border: theme.line,
      primary: theme.accent,
    },
  };

  if (isLoading) return null;

  return (
    <NavigationContainer theme={navTheme} linking={linking}>
      {!user ? (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="PhoneEntry" component={PhoneEntryScreen} />
          <AuthStack.Screen name="OtpVerify" component={OtpVerifyScreen} />
          <AuthStack.Screen name="ScanReferral" component={ScanReferralScreen} />
        </AuthStack.Navigator>
      ) : (
        <View style={{ flex: 1 }}>
          <OfflineBanner />
          <ComplaintFab />
          <AppStack.Navigator screenOptions={{ headerShown: false }}>
            <AppStack.Screen name="Tabs" component={AppTabs} />
          </AppStack.Navigator>
        </View>
      )}
    </NavigationContainer>
  );
}

export default function App() {
  const [spaceGroteskLoaded] = useSpaceGrotesk({ SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold });
  const [interLoaded] = useInter({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  const [monoLoaded] = useIbmPlexMono({ IBMPlexMono_500Medium });
  const fontsLoaded = spaceGroteskLoaded && interLoaded && monoLoaded;

  const onLayoutRootView = useCallback(async () => {
    if (fontsLoaded) await SplashScreen.hideAsync();
  }, [fontsLoaded]);

  useEffect(() => {
    onLayoutRootView();
  }, [onLayoutRootView]);

  useEffect(() => {
    loadStoredLanguage();
  }, []);

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppErrorBoundary><AuthProvider>
          <RootNavigator />
          <StatusBar style="auto" />
        </AuthProvider></AppErrorBoundary>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
