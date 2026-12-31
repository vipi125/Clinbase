import React from "react";
import { AuthPageFrame } from "@/components/auth/AuthPageFrame";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata = {
  title: "Recuperar senha",
};

export default function RecuperarSenhaPage() {
  return (
    <AuthPageFrame
      activeFlow="recuperar-senha"
      eyebrow="Segurança da Conta"
      title="Recuperar acesso"
      description="Informe o e-mail vinculado à sua conta para receber um link temporário de redefinição de senha."
    >
      <ForgotPasswordForm />
    </AuthPageFrame>
  );
}
