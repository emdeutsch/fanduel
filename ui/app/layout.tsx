import "./globals.css";
import type { Metadata } from "next";
import Providers from "./providers";
import RefreshButton from "@/components/RefreshButton";

export const metadata: Metadata = {
  title: "Fanduel Lineup Builder",
  description: "Build lineups with ease",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="sticky top-0 z-30 border-b bg-white/90 backdrop-blur">
          <div className="mx-auto max-w-7xl px-4 py-3 flex items-center gap-4">
            <div className="font-semibold tracking-tight">FD Builder</div>
            <nav className="text-sm text-gray-600 flex items-center gap-4">
              <a className="hover:text-gray-900" href="/">Lineup</a>
              <a className="hover:text-gray-900" href="/saved">Saved</a>
              <a className="hover:text-gray-900" href="/admin">Admin</a>
            </nav>
          </div>
        </header>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
