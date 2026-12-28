"use client";

import { useState } from "react";
import { signIn } from "../session-actions";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const ready = Object.values(config).every(Boolean);

export function GoogleButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function enter() {
    setPending(true);
    setError("");
    try {
      const [app, auth] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
      const name = "raices-internal";
      const existing = app.getApps().find(item => item.name === name);
      const client = existing ? auth.getAuth(existing) : auth.initializeAuth(app.initializeApp(config, name), {
        persistence: auth.inMemoryPersistence, popupRedirectResolver: auth.browserPopupRedirectResolver,
      });
      const provider = new auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      let idToken: string;
      try {
        const credential = await auth.signInWithPopup(client, provider);
        idToken = await credential.user.getIdToken();
      } finally {
        await auth.signOut(client).catch(() => undefined);
      }
      const result = await signIn(idToken);
      if (result?.error) setError(result.error);
    } catch (failure) {
      const code = (failure as { code?: string })?.code;
      setError(code === "auth/unauthorized-domain" ? "Este dominio aún no está autorizado para el acceso con Google."
        : code === "auth/popup-blocked" ? "Permite la ventana emergente de Google e inténtalo de nuevo."
        : "No se pudo completar el acceso con Google.");
    } finally {
      setPending(false);
    }
  }
  return <>
    <button className="button" type="button" disabled={!ready || pending} onClick={enter}>
      <img width="20" height="20" src="/google-mark.png" alt="" />
      {pending ? "Comprobando acceso…" : "Entrar con Google"}
    </button>
    {!ready && <p className="muted">El acceso con Google está pendiente de configuración.</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </>;
}
