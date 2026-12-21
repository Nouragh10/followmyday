import { InfoPage } from "@/components/InfoPage";
export const metadata = { title: "About" };
export default function Page() {
  return <InfoPage title="About FollowMyDay">
    <p>FollowMyDay is a personal planner that is also a gentle social space. Plan your own life, see the parts of your friends’ plans they choose to share, discover routines that work for real people, and keep each other going.</p>
    <p>We believe productivity is better together, and that it should feel warm, personal and pressure-free. That’s why there are no public leaderboards, and why everything you create is private until you decide otherwise.</p>
  </InfoPage>;
}
