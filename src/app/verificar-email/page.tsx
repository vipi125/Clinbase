import React from "react";
import {
  resolveEmailTransportStatus,
  tryResolveCloudflareAuthEnv,
} from "@/auth";
import { AuthPageFrame } from "@/components/auth/AuthPageFrame";
import { VerifyEmailPanel } from "@/components/auth/VerifyEmailPanel";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Verificar e-mail",
};

interface VerificarEmailPageProps {
  readonly searchParams?: Promise<{
    readonly token?: string | string[];
    readonly email?: string | string[];
  }>;
}

export default async function VerificarEmailPage({
  searchParams,
}: VerificarEmailPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const token = Array.isArray(params?.token) ? params?.token[0] : params?.token;
  const email = Array.isArray(params?.email) ? params?.email[0] : params?.email;

  const runtimeEnv = await tryResolveCloudflareAuthEnv();
  const emailStatus = resolveEmailTransportStatus({ env: runtimeEnv });

  return (
    <AuthPageFrame
      activeFlow="verificar-email"
      eyebrow="Confirmação de Identidade"
      title="Verificar endereço de e-mail"
      description="Confirme o e-mail associado à sua conta ou solicite um novo link de verificação."
    >
      <VerifyEmailPanel
        token={token}
        initialEmail={email}
        emailTransportMode={emailStatus.mode}
      />
    </AuthPageFrame>
  );
}
