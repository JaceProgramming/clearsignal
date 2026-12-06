import type { Metadata } from "next";
import "./globals.css";

const description = "Turns a flood of logs into one attack story.";

export const metadata: Metadata = {
  metadataBase: new URL("https://clearsignal.simjae325.workers.dev"),
  title: "ClearSignal",
  description,
  openGraph: { type: "website", siteName: "ClearSignal", title: "ClearSignal", description, url: "/" },
  twitter: { card: "summary_large_image", title: "ClearSignal", description },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
