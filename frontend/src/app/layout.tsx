import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'Nexora — Work smarter. Move forward.',
  description:
    'Responsive work management platform for project-based work, independent tasks, and daily progress updates.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans bg-nexora-bg text-white selection:bg-nexora-blue/35 selection:text-white">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
