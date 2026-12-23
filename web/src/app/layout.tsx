import { Shell } from "@/components/Shell";
import "./globals.css";

export const metadata = {
  title: "WorldScope Analytics — Global Demographic & Urban Intelligence",
  description:
    "Executive insights on 239 countries & territories, 4,079 cities and 984 language records — plain-English analytics with a live population change log.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
