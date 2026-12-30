import type { Metadata, Viewport } from "next";
import { Fira_Code, IBM_Plex_Sans } from "next/font/google";
import { AppFrame } from "@/components/shell/AppFrame";
import { ThemeProvider } from "@/components/shell/ThemeProvider";
import "./globals.css";
import "./ide.css";
import "./mobile.css";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
});

/** VS Code-like monospace for desktop IDE chrome */
const firaCode = Fira_Code({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-fira-code",
});

export const metadata: Metadata = {
  title: "Garmin Running Report",
  description: "Browse running activities and totals from your Garmin SQLite export",
};

/** Device-width layout with safe-area coverage for phones and tablets */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/** Inline script applies stored theme before paint to reduce flash */
const themeInitScript = `
(function(){
  try {
    var key = "garmin-report-theme";
    var stored = localStorage.getItem(key);
    var theme = stored === "dark" || stored === "light" ? stored : "light";
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute(
      "data-layout",
      window.matchMedia("(max-width: 1024px)").matches ? "mobile" : "desktop",
    );
  } catch (e) {}
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light" data-layout="desktop" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${plexSans.variable} ${firaCode.variable}`}>
        <ThemeProvider>
          <AppFrame>{children}</AppFrame>
        </ThemeProvider>
      </body>
    </html>
  );
}
