import i18n from '../i18n';

const en = {
  title: 'Opportunities', offers: 'Jobs', applications: 'Applications', messages: 'Messages', interviews: 'Interviews', notifications: 'Updates',
  search: 'Search jobs', refresh: 'Refresh', empty: 'Nothing here yet.', previous: 'Previous', next: 'Next', details: 'View details', back: 'Back',
  apply: 'Apply', applied: 'Application sent.', withdraw: 'Withdraw application', confirm: 'Confirm withdrawal', cancel: 'Cancel', withdrawn: 'Application withdrawn.',
  contact: 'Message recruiter', write: 'Your message', send: 'Send', sent: 'Message sent.', received: 'Recruiter', mine: 'You',
  open: 'Open conversation', markRead: 'Mark as read', saved: 'Saved.', error: 'Unable to complete this request. Try again.',
  exam: 'Full language exam', examHelp: 'The complete exam opens in your browser. Sign in there with your account.',
  opening: 'Opening browser…', unavailable: 'The website address has not been configured for this build.',
  status: 'Status', location: 'Location', description: 'Description', requirements: 'Requirements', online: 'This action needs a connection.',
};
type Copy = typeof en;
const fr: Copy = {
  title: 'Opportunités', offers: 'Offres', applications: 'Candidatures', messages: 'Messages', interviews: 'Entretiens', notifications: 'Actualités',
  search: 'Rechercher un emploi', refresh: 'Actualiser', empty: 'Aucun élément pour le moment.', previous: 'Précédent', next: 'Suivant', details: 'Voir les détails', back: 'Retour',
  apply: 'Postuler', applied: 'Candidature envoyée.', withdraw: 'Retirer la candidature', confirm: 'Confirmer le retrait', cancel: 'Annuler', withdrawn: 'Candidature retirée.',
  contact: 'Écrire au recruteur', write: 'Votre message', send: 'Envoyer', sent: 'Message envoyé.', received: 'Recruteur', mine: 'Vous',
  open: 'Ouvrir la conversation', markRead: 'Marquer comme lu', saved: 'Enregistré.', error: 'Impossible de terminer cette demande. Réessayez.',
  exam: 'Examen de langue complet', examHelp: 'L’examen complet s’ouvre dans votre navigateur. Connectez-vous avec votre compte.',
  opening: 'Ouverture du navigateur…', unavailable: 'L’adresse du site n’est pas configurée pour cette version.',
  status: 'Statut', location: 'Lieu', description: 'Description', requirements: 'Prérequis', online: 'Cette action nécessite une connexion.',
};
const de: Copy = {
  title: 'Möglichkeiten', offers: 'Stellen', applications: 'Bewerbungen', messages: 'Nachrichten', interviews: 'Gespräche', notifications: 'Mitteilungen',
  search: 'Stellen suchen', refresh: 'Aktualisieren', empty: 'Noch keine Einträge.', previous: 'Zurück', next: 'Weiter', details: 'Details ansehen', back: 'Zurück',
  apply: 'Bewerben', applied: 'Bewerbung gesendet.', withdraw: 'Bewerbung zurückziehen', confirm: 'Rücknahme bestätigen', cancel: 'Abbrechen', withdrawn: 'Bewerbung zurückgezogen.',
  contact: 'Arbeitgeber anschreiben', write: 'Ihre Nachricht', send: 'Senden', sent: 'Nachricht gesendet.', received: 'Arbeitgeber', mine: 'Sie',
  open: 'Unterhaltung öffnen', markRead: 'Als gelesen markieren', saved: 'Gespeichert.', error: 'Die Anfrage konnte nicht abgeschlossen werden. Versuchen Sie es erneut.',
  exam: 'Vollständige Sprachprüfung', examHelp: 'Die vollständige Prüfung öffnet sich im Browser. Melden Sie sich dort mit Ihrem Konto an.',
  opening: 'Browser wird geöffnet…', unavailable: 'Die Website-Adresse wurde für diese Version nicht eingerichtet.',
  status: 'Status', location: 'Ort', description: 'Beschreibung', requirements: 'Voraussetzungen', online: 'Diese Aktion benötigt eine Verbindung.',
};
const ar: Copy = {
  title: 'فرص العمل', offers: 'الوظائف', applications: 'الترشيحات', messages: 'الرسائل', interviews: 'المقابلات', notifications: 'الإشعارات',
  search: 'البحث عن عمل', refresh: 'تحديث', empty: 'لا توجد عناصر حاليًا.', previous: 'السابق', next: 'التالي', details: 'عرض التفاصيل', back: 'رجوع',
  apply: 'تقديم طلب', applied: 'تم إرسال الترشيح.', withdraw: 'سحب الترشيح', confirm: 'تأكيد السحب', cancel: 'إلغاء', withdrawn: 'تم سحب الترشيح.',
  contact: 'مراسلة المشغّل', write: 'رسالتك', send: 'إرسال', sent: 'تم إرسال الرسالة.', received: 'المشغّل', mine: 'أنت',
  open: 'فتح المحادثة', markRead: 'وضع علامة مقروء', saved: 'تم الحفظ.', error: 'تعذّر إتمام الطلب. حاول مجددًا.',
  exam: 'اختبار اللغة الكامل', examHelp: 'يُفتح الاختبار الكامل في المتصفح. سجّل الدخول بحسابك هناك.',
  opening: 'جارٍ فتح المتصفح…', unavailable: 'عنوان الموقع غير مضبوط لهذا الإصدار.',
  status: 'الحالة', location: 'المكان', description: 'الوصف', requirements: 'المتطلبات', online: 'يتطلب هذا الإجراء اتصالًا بالإنترنت.',
};
export function candidateHubCopy(): Copy {
  return ({ en, fr, de, ar } as Record<string, Copy>)[i18n.language.split('-')[0]] ?? en;
}
