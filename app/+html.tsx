import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

/**
 * The web page around the app. The small script picks light or dark from the saved Appearance
 * choice (lib/appearance.ts) before the app loads, so a dark page never flashes white.
 */
const pickLook = `(function(){try{var a="dark";var s=JSON.parse(localStorage.getItem("biblestudyapp-storage")||"null");if(s&&s.state&&s.state.appearance)a=s.state.appearance;if(a==="system")a=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var d=a==="dark";var r=document.documentElement;if(d)r.classList.add("dark");r.style.colorScheme=d?"dark":"light";r.style.backgroundColor=d?"#111827":"#FFFFFF";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#111827":"#FFFFFF");}catch(e){}})();`;

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#111827" />
        <script dangerouslySetInnerHTML={{ __html: pickLook }} />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
