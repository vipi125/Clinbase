import React from "react";
import { redirect } from "next/navigation";
import { getServerActorContext, sanitizeReturnPath } from "@/auth";
import { AuthPageFrame } from "@/components/auth/AuthPageFrame";
import { SignInForm } from "@/components/auth/SignInForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Entrar",
};

interface EntrarPageProps {
  readonly searchParams?: Promise<{
    readonly next?: string | string[];
  }>;
}

export default async function EntrarPage({ searchParams }: EntrarPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const rawNext = Array.isArray(params?.next) ? params?.next[0] : params?.next;
  const safeNext = rawNext ? sanitizeReturnPath(rawNext, "/conta") : null;

  try {
    const actor = await getServerActorContext();
    if (actor.kind === "authenticated") {
      redirect(safeNext ?? "/conta");
    }
  } catch {
    // Se o servico de autenticacao estiver indisponivel neste ambiente,
    // renderiza o formulario normalmente para que o usuario receba feedback claro.
  }

  return (
    <AuthPageFrame
      activeFlow="entrar"
      eyebrow="Acesso à Conta"
      title="Entrar no CLINBASE"
      description="Acesse seus favoritos, histórico recente de consultas e preferências pessoais com seu e-mail e senha."
    >
      <SignInForm nextPath={safeNext} />
    </AuthPageFrame>
  );
}
