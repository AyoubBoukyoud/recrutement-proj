import { Component, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { api } from '../lib/api';
import { Button } from './ui';
import i18n from '../i18n';

export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) {
    const errorName = ['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError'].includes(error.name) ? error.name : 'UnknownError';
    // Random UUID without a platform dependency; this is an incident id, never a credential.
    const eventId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const n = Math.floor(Math.random() * 16); return (c === 'x' ? n : (n & 3) | 8).toString(16); });
    void api.post('/client-incidents', { event_id: eventId, platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web', surface: 'mobile-root', error_name: errorName, build: Constants.expoConfig?.version }).catch(() => {});
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const copy = ({ fr: ['Une erreur est survenue.', 'Réessayer'], de: ['Ein Fehler ist aufgetreten.', 'Erneut versuchen'], ar: ['حدث خطأ.', 'إعادة المحاولة'], en: ['Something went wrong.', 'Try again'] } as Record<string, string[]>)[i18n.language.split('-')[0]] ?? ['Something went wrong.', 'Try again'];
    return <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 20 }}><Text>{copy[0]}</Text><Button title={copy[1]} onPress={() => this.setState({ failed: false })} /></View>;
  }
}
