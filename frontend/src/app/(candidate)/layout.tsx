"use client";

// Layout candidat : Bottom Tab Bar + vérification de la complétion du profil à chaque chargement (règle 1).

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useCandidateProfile } from "@/lib/useCandidateProfile";
import { REQUIRED_SECTION_TO_STEP } from "@/lib/candidateProfile";
import { useLanguage } from "@/context/LanguageContext";
import { useUnreadNotifications } from "@/lib/useUnreadNotifications";
import { candidateNotificationsContentFor } from "@/lib/candidateNotificationsContent";
import { LoadingState } from "@/components/amud/ui";
import { HeaderPreferences } from "@/components/shared/HeaderPreferences";

export default function CandidateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { isLoading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useCandidateProfile();
  const { t, language } = useLanguage();
  const notificationsContent = candidateNotificationsContentFor(language);
  const { unreadCount: unread } = useUnreadNotifications();

  const TABS = [
    { href: "/dashboard", label: t("nav_dashboard"), icon: "home" },
    { href: "/offres", label: t("nav_offres"), icon: "work" },
    { href: "/documents", label: t("nav_documents"), icon: "description" },
    { href: "/profil", label: t("nav_profile"), icon: "person" },
    { href: "/reclamation", label: t("nav_support"), icon: "help_outline" },
    { href: "/messages", label: "Messages", icon: "mail" },
  ];

  useEffect(() => {
    if (isLoading || profileLoading || !profile) return;
    // Support and FAQ must remain reachable when a candidate is stuck during
    // onboarding. The profile gate protects marketplace actions, but it must
    // never prevent a candidate from asking for help.
    if (pathname === "/reclamation" || pathname === "/faq") return;
    const missing = profile.completeness.missing_required[0];
    const incompleteStep = missing
      ? REQUIRED_SECTION_TO_STEP[missing]
      : undefined;
    if (incompleteStep) {
      router.replace(`/profile-creation?step=${incompleteStep}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, profileLoading, profile, pathname]);

  const supportPath = pathname === "/reclamation" || pathname === "/faq";
  const needsOnboarding = !!profile?.completeness.missing_required.length;
  if (!supportPath && (isLoading || profileLoading || needsOnboarding)) {
    return <main className="min-h-screen bg-surface p-6"><LoadingState label={t("loading")} /></main>;
  }

  return (
    <div className="min-h-screen bg-surface lg:flex">
      <HeaderPreferences className="fixed right-2 top-[max(0.5rem,env(safe-area-inset-top))] z-[60] rounded-full bg-surface/90 p-0.5 shadow-soft backdrop-blur-md lg:right-4" />
      {/* Sidebar desktop — remplace la tab bar du bas à partir de lg. */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-outline-variant lg:bg-surface-container-lowest">
        <Link href="/dashboard" className="flex items-center gap-2.5 px-6 py-6">
          <img
            src="/assets/images/logo-mark.png"
            alt=""
            className="h-8 w-8 object-contain"
          />
          <span className="text-base font-extrabold text-primary-dark">
            Amud Skills
          </span>
        </Link>
        <Link
          href="/notifications"
          className="mx-4 mb-3 flex items-center justify-between rounded-xl border border-outline-variant px-3 py-2 text-sm font-bold text-primary"
        >
          <span>{notificationsContent.title}</span>
          {unread > 0 && (
            <span className="rounded-full bg-error px-2 py-0.5 text-xs text-onError">
              {unread}
            </span>
          )}
        </Link>

        <nav
          className="flex-1 space-y-1 px-3"
          aria-label={t("nav_candidate_aria_label")}
        >
          {TABS.map(({ href, label, icon }) => {
            const isActive = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors ${
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-onSurface-variant hover:bg-surface-container-low hover:text-onSurface"
                }`}
              >
                <span
                  className={`material-symbols-outlined ${isActive ? "fill" : ""}`}
                  style={{ fontSize: 22 }}
                >
                  {icon}
                </span>
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="mx-auto flex min-h-screen w-full max-w-md flex-1 flex-col pb-24 shadow-subtle lg:mx-0 lg:max-w-none lg:pb-0 lg:shadow-none">
        <div id="main-content" tabIndex={-1} className="flex-1 outline-none [&>div>header]:pr-[6.75rem]">{children}</div>

        {/* Tab bar mobile — masquée dès lg, remplacée par la sidebar. */}
        <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-md items-center justify-around border-t border-surface-container-high bg-surface-container-lowest/95 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-subtle backdrop-blur-md lg:hidden">
          {TABS.map(({ href, label, icon }) => {
            const isActive = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                title={label}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center px-1 py-1 transition-all duration-200 active:scale-95 ${
                  isActive
                    ? "font-extrabold text-primary"
                    : "text-onSurface-variant hover:text-onSurface"
                }`}
              >
                <div
                  className={`flex items-center justify-center rounded-full px-3 py-1.5 transition-colors ${isActive ? "bg-surface-container-low text-primary" : ""}`}
                >
                  <span
                    className={`material-symbols-outlined ${isActive ? "fill text-primary" : "text-onSurface-variant"}`}
                    style={{ fontSize: 24 }}
                  >
                    {icon}
                  </span>
                </div>
                <span className="mt-0.5 max-w-full truncate text-[10px] leading-tight">
                  {label}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
