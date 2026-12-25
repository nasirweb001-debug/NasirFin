import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NasirFin — EMI & Udhar Ledger",
  description: "Personal finance, EMI, and Udhar tracker",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-[#f4f6f9] text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
