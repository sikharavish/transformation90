import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {title:"Transform 90 | Personal progress",description:"Your body and hair nourishment journey",icons:{icon:"/favicon.svg"}};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="en"><body>{children}</body></html>}
