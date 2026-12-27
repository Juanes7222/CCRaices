"use client";

import Image from "next/image";
import "@fontsource-variable/google-sans";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { getApps, initializeApp } from "firebase/app";
import {
  browserPopupRedirectResolver, connectAuthEmulator, getAuth, GoogleAuthProvider, initializeAuth,
  inMemoryPersistence, signInWithPopup, signOut,
} from "firebase/auth";
import { linkGoogle, signInWithGoogle } from "./account-actions";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const configured = Object.values(config).every(Boolean);

function browserAuth() {
  const name = "raices-google";
  const existing = getApps().find(app => app.name === name);
  if (existing) return getAuth(existing);
  const auth = initializeAuth(initializeApp(config, name), {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const emulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
  if (process.env.NODE_ENV !== "production" && emulator) connectAuthEmulator(auth, emulator);
  return auth;
}

function popupError(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "La ventana de Google se cerró.";
  if (code === "auth/popup-blocked") return "Permite las ventanas emergentes de este sitio y vuelve a intentarlo.";
  if (code === "auth/unauthorized-domain") return "Este dominio aún no está autorizado para Google.";
  if (code === "auth/operation-not-allowed") return "El acceso con Google aún no está habilitado.";
  return "No pudimos conectar con Google. Inténtalo de nuevo.";
}

type AccessError = { message: string; localhostUrl?: string };

function accessError(error: unknown, next: string, link: boolean): AccessError {
  if ((error as { code?: string })?.code !== "auth/unauthorized-domain" || window.location.hostname !== "127.0.0.1") {
    return { message: popupError(error) };
  }
  if (next === "inline") {
    return { message: "Google está disponible en localhost. Puedes entrar con tu correo para continuar con este carrito." };
  }
  const url = new URL(window.location.href);
  url.hostname = "localhost";
  return {
    message: link
      ? "Inicia sesión con tu correo en localhost para vincular Google."
      : "Abre Raíces en localhost para acceder con Google.",
    localhostUrl: url.href,
  };
}

export function GoogleButton({ next, link }: { next: string; link: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<AccessError | null>(null);
  async function continueWithGoogle() {
    if (pending || !configured) return;
    setError(null);
    setPending(true);
    try {
      const auth = browserAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      let idToken: string;
      try {
        const credential = await signInWithPopup(auth, provider);
        idToken = await credential.user.getIdToken();
      } finally {
        await signOut(auth).catch(() => undefined);
      }
      const result = link ? await linkGoogle(idToken) : await signInWithGoogle(idToken, next);
      if (result?.error) setError({ message: result.error });
      else if (link) router.refresh();
    } catch (error) {
      setError(accessError(error, next, link));
    } finally {
      setPending(false);
    }
  }

  return <div className="google-access">
    <button type="button" className="btn account-secondary google-button" disabled={pending || !configured}
      onClick={continueWithGoogle}>
      <Image src="/imagenes/google-mark.png" width={20} height={20} alt="" unoptimized />
      {pending ? "Conectando con Google…" : link ? "Vincular Google" : "Continuar con Google"}
    </button>
    {!configured && <small>Acceso con Google pendiente de configuración.</small>}
    {error && <small className="account-error" role="alert">
      {error.message} {error.localhostUrl && <a className="text-link" href={error.localhostUrl}>Abrir en localhost</a>}
    </small>}
  </div>;
}
