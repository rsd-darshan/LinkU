import { redirect } from "next/navigation";

/** /feed duplicated the home route exactly; nothing in the app links here anymore. */
export default function FeedPage() {
  redirect("/");
}
