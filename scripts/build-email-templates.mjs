// node --experimental-strip-types scripts/build-email-templates.mjs
// Writes the Supabase Auth template (paste into Auth > Email Templates).
import { writeFileSync } from "node:fs";
import { signInCodeEmail } from "../supabase/functions/_shared/email.ts";

const out = "supabase/email-templates/";
writeFileSync(out + "sign-in-code.html", signInCodeEmail().html);
console.log("ok");
