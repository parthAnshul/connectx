import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ConnectX · room status",
  description: "See which rooms are free right now.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <main className="wrap">{children}</main>
        <footer className="foot">
          ConnectX stores an anonymous ID on this device to count visits. No names or contacts are collected.
        </footer>
      </body>
    </html>
  );
}
