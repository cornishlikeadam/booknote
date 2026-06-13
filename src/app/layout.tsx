import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BOOK.NOTE — talk to your library",
  description:
    "Upload books, PDFs, notes, and documents. Ask questions, search by meaning, generate tailored outputs, and listen.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
