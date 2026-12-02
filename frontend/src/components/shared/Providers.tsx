"use client";

import { useEffect, useState } from "react";
import { usePathname } from 'next/navigation';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/context/AuthContext";
import { ProfileProvider } from "@/context/ProfileContext";
import { NetworkProvider } from "@/context/NetworkContext";
import { LanguageProvider, useLanguage } from "@/context/LanguageContext";
import { ThemeProvider, useTheme } from "@/context/ThemeContext";
import { SettingsProvider } from "@/context/SettingsContext";
import { OfflineBanner } from "./OfflineBanner";
import { ImpersonationBanner } from '@/components/ImpersonationBanner';
import { PhoneVerificationGate } from '@/components/PhoneVerificationGate';
import { CandidateOnboardingGate } from '@/components/CandidateOnboardingGate';
import { SyncBadge } from "./SyncBadge";
import { InstallPrompt } from "./InstallPrompt";
import { GoogleAnalytics } from '@/components/analytics/GoogleAnalytics';
import { DemoTools } from '@/components/demo/DemoTools';

// Reflète la langue choisie sur <html lang/dir> (RTL pour l'arabe) partout dans l'app.
function HtmlLangSync() {
  const { language, dir } = useLanguage();
  const pathname = usePathname();
  const routeLanguage = pathname.startsWith('/ar/') ? 'ar' : pathname.startsWith('/de/') ? 'de' : pathname.startsWith('/fr/') ? 'fr' : language;
  const routeDirection = routeLanguage === 'ar' ? 'rtl' : dir;

  useEffect(() => {
    document.documentElement.lang = routeLanguage;
    document.documentElement.dir = routeDirection;
  }, [routeLanguage, routeDirection]);

  return null;
}

// Reflète le thème résolu (clair/sombre/système) sur <html class="dark"> partout dans l'app.
// Le script inline de layout.tsx pose déjà la classe avant hydratation (anti-flash) ; cet
// effet la garde synchronisée quand l'utilisateur change de mode ou que l'OS bascule.
function HtmlThemeSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
    document.documentElement.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  // Un seul client par montage : recréé à chaque rendu, il perdrait son cache
  // et redéclencherait toutes les requêtes des écrans recruteur/admin/agent.
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ProfileProvider>
          <NetworkProvider>
            <LanguageProvider>
              <SettingsProvider>
                <ThemeProvider>
                  <HtmlLangSync />
                  <HtmlThemeSync />
                  <GoogleAnalytics />
                  <OfflineBanner />
                  <ImpersonationBanner />
                  <PhoneVerificationGate />
                  <DemoTools />
                  {children}
                  {/* Rendered after the page so the modal is painted above it. */}
                  <CandidateOnboardingGate />
                  <SyncBadge />
                  <InstallPrompt />
                </ThemeProvider>
              </SettingsProvider>
            </LanguageProvider>
          </NetworkProvider>
        </ProfileProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
