import type { LanguageCode } from './languages';

export const RELEASE_CHECK_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    "ar": {
        "Invite code (optional)": "رمز الدعوة (اختياري)",
        "Check your invite code, or leave it blank to continue.": "تحقق من رمز الدعوة أو اتركه فارغًا للمتابعة.",
        "Could not save your invite code. Try again or leave it blank.": "تعذّر حفظ رمز الدعوة. حاول مجددًا أو اتركه فارغًا."
    },
    "de": {
        "Invite code (optional)": "Einladungscode (optional)",
        "Check your invite code, or leave it blank to continue.": "Prüfe deinen Einladungscode oder lasse das Feld leer, um fortzufahren.",
        "Could not save your invite code. Try again or leave it blank.": "Dein Einladungscode konnte nicht gespeichert werden. Versuche es erneut oder lasse das Feld leer."
    },
    "fr": {
        "Invite code (optional)": "Code d’invitation (facultatif)",
        "Check your invite code, or leave it blank to continue.": "Vérifie ton code d’invitation ou laisse le champ vide pour continuer.",
        "Could not save your invite code. Try again or leave it blank.": "Impossible d’enregistrer ton code d’invitation. Réessaie ou laisse le champ vide."
    },
    "es": {
        "Invite code (optional)": "Código de invitación (opcional)",
        "Check your invite code, or leave it blank to continue.": "Revisa tu código de invitación o deja el campo vacío para continuar.",
        "Could not save your invite code. Try again or leave it blank.": "No se pudo guardar tu código de invitación. Inténtalo de nuevo o deja el campo vacío."
    },
    "it": {
        "Invite code (optional)": "Codice invito (facoltativo)",
        "Check your invite code, or leave it blank to continue.": "Controlla il codice invito o lascia il campo vuoto per continuare.",
        "Could not save your invite code. Try again or leave it blank.": "Impossibile salvare il codice invito. Riprova o lascia il campo vuoto."
    },
    "nl": {
        "Invite code (optional)": "Uitnodigingscode (optioneel)",
        "Check your invite code, or leave it blank to continue.": "Controleer je uitnodigingscode of laat het veld leeg om door te gaan.",
        "Could not save your invite code. Try again or leave it blank.": "Je uitnodigingscode kon niet worden opgeslagen. Probeer het opnieuw of laat het veld leeg."
    },
    "tr": {
        "Invite code (optional)": "Davet kodu (isteğe bağlı)",
        "Check your invite code, or leave it blank to continue.": "Davet kodunu kontrol et veya devam etmek için alanı boş bırak.",
        "Could not save your invite code. Try again or leave it blank.": "Davet kodun kaydedilemedi. Tekrar dene veya alanı boş bırak."
    }
};
