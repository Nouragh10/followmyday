import { InfoPage } from "@/components/InfoPage";
export const metadata = { title: "Privacy" };
export default function Page() {
  return <InfoPage title="Privacy">
    <p><b>Draft:</b> this page needs to be reviewed by a lawyer before launch.</p>
    <h2>Private by default</h2>
    <p>Every task, event, note, habit, goal, routine and space you create starts as “Only me”. You can change who sees each item: only you, selected friends, all friends, or the public.</p>
    <h2>Enforced by the database</h2>
    <p>Visibility rules are enforced with row-level security in our database, so a hidden item is never sent to anyone who isn’t allowed to see it.</p>
    <h2>Your data, your call</h2>
    <ul><li>Export everything from Settings → Data export.</li><li>Delete your account and all of its data from Settings → Account.</li><li>Block or report anyone, at any time.</li></ul>
  </InfoPage>;
}
