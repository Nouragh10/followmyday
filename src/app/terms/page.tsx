import { InfoPage } from "@/components/InfoPage";
export const metadata = { title: "Terms" };
export default function Page() {
  return <InfoPage title="Terms of Service">
    <p><b>Draft:</b> this page needs to be reviewed by a lawyer before launch.</p>
    <p>By using FollowMyDay you agree to use it kindly and lawfully, to only share content you have the right to share, and to respect other people’s privacy choices.</p>
  </InfoPage>;
}
