import { InfoPage } from "@/components/InfoPage";
export const metadata = { title: "Setup" };
export default function Page() {
  return <InfoPage title="Connect your Supabase project">
    <p>FollowMyDay needs a Supabase project for accounts and data. The full guide is in <code>README.md</code>; the short version:</p>
    <ol className="ml-5 list-decimal space-y-2">
      <li>Create a free project at supabase.com.</li>
      <li>Run the SQL files in <code>supabase/migrations</code> in order (SQL editor, or <code>supabase db push</code>).</li>
      <li>Copy <code>.env.example</code> to <code>.env.local</code> and fill in the project URL and anon key.</li>
      <li>Restart <code>npm run dev</code>.</li>
    </ol>
  </InfoPage>;
}
