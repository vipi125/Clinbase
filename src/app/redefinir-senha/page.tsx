import React from "react";
import { AuthPageFrame } from "@/components/auth/AuthPageFrame";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Redefinir senha",
};

interface RedefinirSenhaPageProps {
  readonly searchParams?: Promise<{
    readonly token?: string | string[];
    readonly error?: string | string[];
  }>;
}

export default async function RedefinirSenhaPage({
  searchParams,
}: RedefinirSenhaPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const token = Array.isArray(params?.token) ? params?.token[0] : params?.token;
  const urlError = Array.isArray(params?.error)
    ? params?.error[0]
    : params?.error;

  return (
    <AuthPageFrame
      activeFlow="redefinir-senha"
      eyebrow="Segurança da Conta"
      title="Definir nova senha"
      description="Escolha uma nova senha para sua conta. Após a confirmação, todas as sessões anteriores serão encerradas automaticamente."
    >
      <ResetPasswordForm token={token} urlError={urlError} />
    </AuthPageFrame>
  );
}
