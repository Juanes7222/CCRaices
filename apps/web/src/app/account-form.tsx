"use client";

import { useActionState, useId, useState } from "react";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { signOut, submitAccount } from "./account-actions";
import { GoogleAccess } from "./google-access";

function PasswordField({ register }: { register: boolean }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return <div className="password-field">
    <label htmlFor={id}>Contraseña</label>
    {register && <small id={id + "-hint"}>Mínimo 12 caracteres</small>}
    <div className="password-entry">
      <input id={id} type={visible ? "text" : "password"} name="password" required
        autoComplete={register ? "new-password" : "current-password"} minLength={register ? 12 : 1} maxLength={128}
        autoCapitalize="none" spellCheck={false} aria-describedby={register ? id + "-hint" : undefined} />
      <button type="button" onClick={() => setVisible(!visible)} aria-controls={id}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}>
        {visible ? <EyeOff /> : <Eye />}
      </button>
    </div>
  </div>;
}

export function AccountForm({ next = "cuenta", compact = false, startWithRegistration = false }: {
  next?: string; compact?: boolean; startWithRegistration?: boolean;
}) {
  const [register, setRegister] = useState(startWithRegistration);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [edited, setEdited] = useState(false);
  const [state, action, pending] = useActionState(submitAccount, {});
  const mode = register ? "register" : "login";

  return <div className={compact ? "account-form compact" : "account-form"}>
    {!compact && <h1 aria-live="polite"><span key={mode}>{register ? "Crear cuenta" : "Iniciar sesión"}</span></h1>}
    {next === "carrito" && <p className="account-intro">Guarda tu carrito para continuar en otro dispositivo.</p>}
    {next === "pedidos" && <p className="account-intro">Accede a tu cuenta para consultar tus pedidos.</p>}
    <div className="account-mode">
      {register ? "¿Ya tienes cuenta?" : "¿Primera vez en Raíces?"}{" "}
      <button type="button" onClick={() => { setRegister(!register); setEdited(true); }} disabled={pending}>
        {register ? "Iniciar sesión" : "Crear cuenta"}
      </button>
    </div>
    <GoogleAccess next={next} />
    <div className="account-divider">o con tu correo</div>
    <form action={action} onSubmit={() => setEdited(false)} onChange={() => setEdited(true)}>
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="next" value={next} />
      <fieldset disabled={pending} className="account-fields">
        {register && <label className="account-name">Nombre
          <input name="name" autoComplete="name" value={name} onChange={e => setName(e.target.value)}
            minLength={2} maxLength={100} required />
        </label>}
        <label>Correo electrónico
          <input type="email" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
            value={email} onChange={e => setEmail(e.target.value)} maxLength={254} required />
        </label>
        <PasswordField key={mode} register={register} />
      </fieldset>
      {state.error && !edited && <p className="account-error" role="alert">{state.error}</p>}
      <button className="btn primary" disabled={pending}>
        {pending ? <>Un momento… <LoaderCircle /></> : <>{register ? "Crear mi cuenta" : "Entrar a mi cuenta"} <ArrowRight /></>}
      </button>
    </form>
  </div>;
}

export function SignOutForm() {
  const [state, action, pending] = useActionState(signOut, {});
  return <form action={action}>
    {state.error && <p className="account-error" role="alert">{state.error}</p>}
    <button className="btn account-secondary" disabled={pending}>{pending ? "Cerrando sesión…" : "Cerrar sesión"}</button>
  </form>;
}
