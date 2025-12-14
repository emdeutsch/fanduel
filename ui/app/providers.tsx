"use client";

import { BuilderProvider } from "@/lib/store";

export default function Providers({ children }: { children: React.ReactNode }) {
  return <BuilderProvider>{children}</BuilderProvider>;
}
