import type { Metadata } from "next";
import { Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { AccountLinkFallback } from "@/components/account-link";
import { HeaderAccount } from "@/components/header-account";
import { SiteHeader } from "@/components/site-header";
import { cn } from "@/lib/utils";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "CareAtlas",
  description:
    "Plan broadband and device investments that improve digital healthcare access in Mississippi.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={cn(
        "h-full font-sans antialiased",
        instrumentSans.variable,
        jetBrainsMono.variable,
      )}
    >
      <body className="flex min-h-full flex-col">
        <SiteHeader
          account={
            <Suspense fallback={<AccountLinkFallback />}>
              <HeaderAccount />
            </Suspense>
          }
        />
        {children}
      </body>
    </html>
  );
}
