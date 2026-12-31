import React from "react";
import { redirect } from "next/navigation";
import { getServerActorContext, sanitizeReturnPath } from "@/auth";
import { AuthPageFrame } from "@/components/auth/AuthPageFrame";
import { SignUpForm } from "@/components/auth/SignUpForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Criar conta gratuita",
};

interface CadastroPageProps {
  readonly searchParams?: Promise<{
    readonly next?: string | string[];
  }>;
}

export default async function CadastroPage({
  searchParams,
}: CadastroPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const rawNext = Array.isArray(params?.next) ? params?.next[0] : params?.next;
  const safeNext = rawNext ? sanitizeReturnPath(rawNext, "/conta") : null;

  try {
    const actor = await getServerActorContext();
    if (actor.kind === "authenticated") {
      redirect(safeNext ?? "/conta");
    }
  } catch {
    // Mantem o formulario disponivel se o banco de autenticacao nao estiver conectado.
  }

  return (
    <AuthPageFrame
      activeFlow="cadastro"
      eyebrow="Cadastro Gratuito"
      title="Criar conta no CLINBASE"
      description="Crie sua conta gratuita para salvar favoritos, acompanhar histórico de consultas e personalizar preferências de leitura."
    >
      <SignUpForm nextPath={safeNext} />
    </AuthPageFrame>
  );
}
