import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "THE LOOKBOOK — Your wardrobe, reimagined",
  description: "A personal virtual wardrobe and outfit planner."
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}