import { InfoPage } from "@/components/InfoPage";
export const metadata = { title: "Community guidelines" };
export default function Page() {
  return <InfoPage title="Community guidelines">
    <ul>
      <li>Encourage, don’t compare. Everyone moves at their own pace.</li>
      <li>Respect privacy. Don’t screenshot or share what friends show you without asking.</li>
      <li>Share routines and templates that are yours to share.</li>
      <li>No harassment, hate or spam. Use Block and Report whenever you need to.</li>
    </ul>
  </InfoPage>;
}
