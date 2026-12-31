import { NextResponse } from "next/server";
import {
  resolveEmailTransportStatus,
  tryResolveCloudflareAuthEnv,
} from "@/auth";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const runtimeEnv = await tryResolveCloudflareAuthEnv();
  const status = resolveEmailTransportStatus({ env: runtimeEnv });

  return NextResponse.json(
    {
      providerConfigured: status.providerConfigured,
      mode: status.mode,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
