import { BadRequestException, Injectable, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { z } from "zod";

const request = z.strictObject({ idToken: z.string().min(32).max(12_000) });
const identity = z.object({
  uid: z.string().min(1).max(128),
  email: z.string().max(254).toLowerCase().pipe(z.email()),
});

@Injectable()
export class FirebaseGoogleService {
  private auth?: Auth;

  async verify(body: unknown) {
    const input = request.safeParse(body);
    if (!input.success) throw new BadRequestException("No se pudo recibir la credencial de Google.");
    const auth = this.getAuth();
    const decoded = await auth.verifyIdToken(input.data.idToken).catch((error: { code?: string }) => {
      if (["auth/internal-error", "auth/invalid-credential", "app/network-error"].includes(error?.code ?? "")) {
        throw new ServiceUnavailableException("No pudimos verificar el acceso con Google. Inténtalo de nuevo.");
      }
      throw new UnauthorizedException("La credencial de Google venció o no es válida. Vuelve a iniciar sesión.");
    });
    if (decoded.firebase?.sign_in_provider !== "google.com" || decoded.email_verified !== true) {
      throw new UnauthorizedException("Usa una cuenta de Google con el correo verificado.");
    }
    const result = identity.safeParse(decoded);
    if (!result.success) throw new UnauthorizedException("No se pudo confirmar la identidad de Google.");
    const displayName = typeof decoded.name === "string" ? decoded.name.replace(/\p{Cc}/gu, "").trim().slice(0, 100) : "";
    return { ...result.data, name: displayName || result.data.email.split("@")[0].slice(0, 100) };
  }

  private getAuth() {
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    if (!projectId || (process.env.NODE_ENV === "production" && process.env.FIREBASE_AUTH_EMULATOR_HOST)) {
      throw new ServiceUnavailableException("El acceso con Google aún no está configurado.");
    }
    if (this.auth) return this.auth;
    const name = "raices-google";
    const app = getApps().find(item => item.name === name) ?? initializeApp({ projectId }, name);
    this.auth = getAuth(app);
    return this.auth;
  }
}
