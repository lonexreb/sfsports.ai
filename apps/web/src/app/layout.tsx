import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './globals.css';

const archivo = localFont({ src: './fonts/archivo.woff2', variable: '--archivo', weight: '100 900', declarations: [{ prop: 'font-stretch', value: '62% 125%' }], display: 'swap' });

export const metadata: Metadata = { title: { default: 'sfsports.ai', template: '%s, sfsports.ai' }, description: 'Game film and reports for basketball coaches.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#2f5fb8' };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={archivo.variable}><body>{children}</body></html>;
}
