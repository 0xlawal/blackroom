import type { Metadata } from "next";
import { Montserrat, IBM_Plex_Mono, Instrument_Serif, Red_Rose } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

const instrument = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument",
  display: "swap",
});

/* Combo 3 "The Modern Classic" (wild-kind.co): Instrument Serif for
 * statements, Red Rose for subheads, Montserrat for UI and body — plus
 * IBM Plex Mono as the data voice the pairing list doesn't cover. */
const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

const redRose = Red_Rose({
  subsets: ["latin"],
  variable: "--font-red-rose",
  display: "swap",
});

const plex = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex",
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
      className={`${instrument.variable} ${montserrat.variable} ${redRose.variable} ${plex.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <div className="safelight-glow" aria-hidden="true" />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
