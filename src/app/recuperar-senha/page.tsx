import React from "react";
import {
  resolveEmailTransportStatus,
  tryResolveCloudflareAuthEnv,
} from "@/auth";
import { AuthPageFrame } from "@/components/auth/AuthPageFrame";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Recuperar senha",
};

export default async function RecuperarSenhaPage() {
  const runtimeEnv = await tryResolveCloudflareAuthEnv();
  const emailStatus = resolveEmailTransportStatus({ env: runtimeEnv });

  return (
    <AuthPageFrame
      activeFlow="recuperar-senha"
      eyebrow="Segurança da Conta"
      title="Recuperar acesso"
      description="Informe o e-mail vinculado à sua conta para receber um link temporário de redefinição de senha."
    >
      <ForgotPasswordForm emailTransportMode={emailStatus.mode} />
    </AuthPageFrame>
  );
}
