import { eq, desc, inArray } from "drizzle-orm";
import { db } from "../index.js";
import { posts, feedFollows } from "../schema.js";

export async function createPost(post: {
  title: string;
  url: string;
  description?: string;
  publishedAt?: Date;
  feedId: string;
}) {
  const [newPost] = await db
    .insert(posts)
    .values({
      title: post.title,
      url: post.url,
      description: post.description,
      publishedAt: post.publishedAt,
      feedId: post.feedId,
    })
    .onConflictDoNothing({ target: posts.url })
    .returning();

  return newPost;
}

export async function getPostsForUser(userId: string, limit: number = 2) {
  const userFollows = await db
    .select({ feedId: feedFollows.feedId })
    .from(feedFollows)
    .where(eq(feedFollows.userId, userId));

  if (userFollows.length === 0) {
    return [];
  }

  const feedIds = userFollows.map((f) => f.feedId);

  return await db
    .select()
    .from(posts)
    .where(inArray(posts.feedId, feedIds))
    .orderBy(desc(posts.publishedAt), desc(posts.createdAt))
    .limit(limit);
}