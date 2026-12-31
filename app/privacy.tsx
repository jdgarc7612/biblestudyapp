import { Link } from "expo-router";
import { CookieSettingsButton } from "../components/consent-banner";
import { LegalPage } from "../components/legal-page";
import { PRIVACY } from "../data/legal";

export default function PrivacyScreen() {
  return (
    <LegalPage title="Privacy Policy" sections={PRIVACY}>
      <Link href="https://omeora.com/privacy/" className="self-start text-base font-semibold underline mb-4">
        Website privacy and early-access signup
      </Link>
      <Link href="https://omeora.com/delete-account/" className="self-start text-base font-semibold underline mb-4">
        Request account deletion
      </Link>
      <CookieSettingsButton />
    </LegalPage>
  );
}
