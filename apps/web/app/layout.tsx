import type { Metadata, Viewport } from "next";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/600.css";
import "@fontsource/vazirmatn/700.css";
import "@fontsource/vazirmatn/800.css";
import "./globals.css";
import { StoreProvider } from "../lib/store";
import { Toaster } from "../components/ui/Toaster";

export const metadata: Metadata = {
  title: { default: "کوانت‌ترید | دستیار کوانت و کپی‌ترید امن", template: "%s | کوانت‌ترید" },
  description:
    "تحلیل ۵لایه ۲۰۰ رمزارز برتر با رنج ورود، سه حد سود و نرخ برد واقعی؛ استودیوی استراتژی با بک‌تست آنی؛ کپی‌ترید غیرحضانتی روی CoinEx، BingX، Toobit و LBank.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#080b11" },
    { media: "(prefers-color-scheme: light)", color: "#f5f7fa" },
  ],
  width: "device-width",
  initialScale: 1,
};

// قبل از رندر، تم ذخیره‌شده را اعمال می‌کند تا صفحه چشمک نزند.
const themeScript = `(function(){try{var t=localStorage.getItem('qt.theme');if(!t){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='dark'}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <StoreProvider>
          {children}
          <Toaster />
        </StoreProvider>
      </body>
    </html>
  );
}
