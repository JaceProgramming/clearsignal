import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Signal in the Noise",
  description: "Turns a flood of logs into one attack story.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
