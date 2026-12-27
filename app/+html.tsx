import { ScrollViewStyleReset, useServerDocumentContext } from "expo-router/html";
import type { PropsWithChildren } from "react";

import { DUO_HEAD_SCRIPT, DUO_HEAD_STYLE } from "../lib/duo";

/**
 * The web page around the app. The small script picks light or dark from the saved Appearance
 * choice (lib/appearance.ts) before the app loads, so a dark page never flashes white.
 */
const pickLook = `(function(){try{var a="dark";var s=JSON.parse(localStorage.getItem("biblestudyapp-storage")||"null");if(s&&s.state&&s.state.appearance)a=s.state.appearance;if(a==="system")a=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var d=a==="dark";var r=document.documentElement;if(d)r.classList.add("dark");r.style.colorScheme=d?"dark":"light";r.style.backgroundColor=d?"#111827":"#FFFFFF";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#111827":"#FFFFFF");}catch(e){}})();`;

export default function Root({ children }: PropsWithChildren) {
  // Expo Router 58 passes the page's styles, fonts and JavaScript in these. Without them the
  // exported page never loads its code and stays on the loading spinner.
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#111827" />
        {/* Home Screen saves (Safari "Add to Home Screen", Chrome "Install app"): the lamp icon,
            the name Omeora, and opening full screen like an app. Files live in public/. */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-title" content="Omeora" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <script dangerouslySetInnerHTML={{ __html: pickLook }} />
        {/* iPhone Duo only: lets the app use the status strip beside the screen (lib/duo.ts). */}
        <script dangerouslySetInnerHTML={{ __html: DUO_HEAD_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: DUO_HEAD_STYLE }} />
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
