import type { Metadata } from "next";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/600.css";
import "@fontsource/vazirmatn/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "کوانت‌ترید | پلتفرم هوشمند تحلیل و کپی‌ترید رمزارز",
  description: "تحلیل ۵لایه ۲۰۰ رمزارز برتر، استودیوی استراتژی و کپی‌ترید امن",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className="dark">
      <body className="bg-[#0b0f17] text-slate-100 antialiased selection:bg-emerald-500/30">
        {children}
      </body>
    </html>
  );
}
