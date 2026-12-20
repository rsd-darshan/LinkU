import { FeedClient } from "@/components/feed/feed-client";

type HomePageProps = {
  searchParams: Promise<{ post?: string }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const { post } = await searchParams;
  return (
    <section className="min-h-0" aria-label="Feed">
      <FeedClient initialPostId={post} />
    </section>
  );
}
