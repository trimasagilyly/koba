import type { Metadata } from "next";
import "@fontsource-variable/ibm-plex-sans";
import "@fontsource/ibm-plex-mono/400.css";
import "./globals.css";
import { Shell } from "./components/shell.tsx";

export const metadata: Metadata = { title: "PoliSim", description: "Agent-based market microstructure research workbench." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body><Shell>{children}</Shell></body></html>;
}
