import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NasirFin — EMI, Udhar & Salary Ledger",
  description: "Personal luxury finance, EMI, Udhar, and attendance salary tracker",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased pb-24">
        {children}
      </body>
    </html>
  );
}
