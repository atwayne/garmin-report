import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { LlmHistoryButton } from "@/components/LlmHistoryButton";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "Garmin Running Report",
  description: "Browse running activities and totals from your Garmin SQLite export",
};

/** Inline script applies stored theme before paint to reduce flash */
const themeInitScript = `
(function(){
  try {
    var key = "garmin-report-theme";
    var stored = localStorage.getItem(key);
    var theme = stored === "dark" || stored === "light" ? stored : "light";
    document.documentElement.setAttribute("data-theme", theme);
  } catch (e) {}
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${plexSans.variable} ${plexMono.variable}`}>
        <ThemeProvider>
          <div className="app-shell">
            <header className="app-header">
              <div>
                <h1 className="app-header__title">Garmin Running Report</h1>
                <p className="app-header__subtitle">
                  Distance, pace, and effort from your local Garmin database
                </p>
              </div>
              <div className="app-header__actions">
                <LlmHistoryButton />
                <ThemeSwitcher />
              </div>
            </header>
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
