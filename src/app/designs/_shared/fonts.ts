import {
  IBM_Plex_Sans_Condensed,
  Newsreader,
  Public_Sans,
  Schibsted_Grotesk,
  Source_Serif_4,
  Spectral,
} from "next/font/google";

const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader" });
const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-public-sans" });
const schibsted = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-schibsted" });
const sourceSerif = Source_Serif_4({ subsets: ["latin"], variable: "--font-source-serif" });
const spectral = Spectral({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-spectral" });
const plex = IBM_Plex_Sans_Condensed({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-condensed",
});

export const fontVariables = [newsreader, publicSans, schibsted, sourceSerif, spectral, plex]
  .map((font) => font.variable)
  .join(" ");
