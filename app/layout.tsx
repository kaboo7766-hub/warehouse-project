import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ERP | إدارة التشغيل واللوجستيات",
  description: "نظام مركزي لإدارة المخازن والسيارات والتشغيل والفروع",
  applicationName: "ERP Operations & Logistics",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#102a43",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}