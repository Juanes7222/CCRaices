import { redirect } from "next/navigation";
import { readTeamMember } from "../api";
import { GoogleButton } from "./google-button";
import { Brand } from "../brand";

export const metadata = { title: "Iniciar sesión" };

export default async function Login() {
  const member = await readTeamMember();
  if ("data" in member) redirect("/postulaciones");
  return <main className="login">
    <section>
      <Brand />
      <h1>Panel interno</h1>
      <p className="muted">Ingresa con la cuenta de Google que usas en el equipo de Raíces.</p>
      <GoogleButton />
    </section>
  </main>;
}
