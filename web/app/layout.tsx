import type { Metadata } from "next";
import { DM_Serif_Display, Poppins, Red_Hat_Display, Red_Hat_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

/* Wild Kind Combo 4 "The Bold Statement" (DM Serif Display headings,
 * Poppins subheads, Red Hat Display body) plus Red Hat Mono from Combo 5
 * — the sibling face — as the data voice. Every role from the article. */
const display = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-dm-serif",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  variable: "--font-poppins",
  display: "swap",
});

const redHat = Red_Hat_Display({
  subsets: ["latin"],
  variable: "--font-red-hat",
  display: "swap",
});

const redHatMono = Red_Hat_Mono({
  subsets: ["latin"],
  variable: "--font-red-hat-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Blackroom — sealed limit order dark pool",
  description:
    "An encrypted call-auction dark pool on Zama FHEVM. Orders stay sealed through the window; fills clear on ciphertexts.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${poppins.variable} ${redHat.variable} ${redHatMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <div className="safelight-glow" aria-hidden="true" />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
