import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import { useTheme, fonts } from '../theme';
import { IdCardIcon, DocumentsIcon, LevelsIcon, AccountIcon, TasksIcon } from '../components/icons';
import ProfileBuilderScreen from '../screens/profile-builder/ProfileBuilderScreen';
import DocumentsScreen from '../screens/DocumentsScreen';
import DailyTasksScreen from '../screens/DailyTasksScreen';
import LanguageAssessmentScreen from '../screens/LanguageAssessmentScreen';
import AccountScreen from '../screens/AccountScreen';
import OpportunitiesScreen from '../screens/OpportunitiesScreen';
import { candidateHubCopy } from '../lib/candidateHubCopy';

export type AppTabParamList = {
  Opportunities: undefined;
  Profile: undefined;
  Daily: undefined;
  Documents: undefined;
  Language: undefined;
  Account: undefined;
};

const Tab = createBottomTabNavigator<AppTabParamList>();

function TabLabel({ label, color }: { label: string; color: string }) {
  return (
    <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 11, letterSpacing: 0.2, color, marginTop: 2 }}>
      {label}
    </Text>
  );
}

export default function AppTabs() {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.line,
          borderTopWidth: 1,
          height: 64,
          paddingTop: 8,
          paddingBottom: 8,
        },
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.inkMuted,
      }}
    >
      <Tab.Screen name="Opportunities" component={OpportunitiesScreen} options={{ tabBarLabel: ({ color }) => <TabLabel label={candidateHubCopy().offers} color={color} />, tabBarIcon: ({ color }) => <TasksIcon color={color} /> }} />
      <Tab.Screen
        name="Profile"
        component={ProfileBuilderScreen}
        options={{
          tabBarIcon: ({ color }) => <IdCardIcon color={color} />,
          tabBarLabel: ({ color }) => <TabLabel label={t('tab_profile')} color={color} />,
        }}
      />
      {/* Second, not last: once the dossier is built this is the thing a
          returning candidate opens the app for. */}
      <Tab.Screen
        name="Daily"
        component={DailyTasksScreen}
        options={{
          tabBarIcon: ({ color }) => <TasksIcon color={color} />,
          tabBarLabel: ({ color }) => <TabLabel label={t('tab_daily')} color={color} />,
        }}
      />
      <Tab.Screen
        name="Documents"
        component={DocumentsScreen}
        options={{
          tabBarIcon: ({ color }) => <DocumentsIcon color={color} />,
          tabBarLabel: ({ color }) => <TabLabel label={t('tab_documents')} color={color} />,
        }}
      />
      <Tab.Screen
        name="Language"
        component={LanguageAssessmentScreen}
        options={{
          tabBarIcon: ({ color }) => <LevelsIcon color={color} />,
          tabBarLabel: ({ color }) => <TabLabel label={t('tab_language')} color={color} />,
        }}
      />
      <Tab.Screen
        name="Account"
        component={AccountScreen}
        options={{
          tabBarIcon: ({ color }) => <AccountIcon color={color} />,
          tabBarLabel: ({ color }) => <TabLabel label={t('tab_account')} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}
