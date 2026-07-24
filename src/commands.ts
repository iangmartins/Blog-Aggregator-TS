import { createUser, getUserByName, deleteAllUsers, getUsers } from "./lib/db/queries/users.js";
import { createFeed, getFeeds, getFeedByUrl, getNextFeedToFetch, markFeedFetched } from "./lib/db/queries/feeds.js";
import { createFeedFollow, getFeedFollowsForUser, deleteFeedFollow } from "./lib/db/queries/feedFollows.js";
import { createPost, getPostsForUser } from "./lib/db/queries/posts.js";
import { readConfig, setUser } from "./config.js";
import { fetchFeed } from "./rss.js";
import { Feed, User } from "./lib/db/schema.js";

export type CommandHandler = (cmdName: string, ...args: string[]) => Promise<void>;

export type CommandsRegistry = {
  [key: string]: CommandHandler;
};

export type UserCommandHandler = (
  cmdName: string,
  user: User,
  ...args: string[]
) => Promise<void>;

export type middlewareLoggedIn = (handler: UserCommandHandler) => CommandHandler;

export function registerCommand(
  registry: CommandsRegistry,
  cmdName: string,
  handler: CommandHandler
): void {
  registry[cmdName] = handler;
}

export async function runCommand(
  registry: CommandsRegistry,
  cmdName: string,
  ...args: string[]
) {
  const handler = registry[cmdName];

  if (!handler) {
    throw new Error(`Unknown command: ${cmdName}`);
  }

  await handler(cmdName, ...args);
}

export async function handlerLogin(cmdName: string, ...args: string[]): Promise<void> {
  if (args.length === 0 || !args[0]) {
    throw new Error("A username is required for the login command.");
  }

  const username = args[0];

  const user = await getUserByName(username);
  if (!user) {
    throw new Error(`User '${username}' does not exist.`);
  }

  setUser(username);
  console.log(`User set to ${username}`);
}

export async function handlerRegister(cmdName: string, ...args: string[]): Promise<void> {
  if (args.length === 0 || !args[0]) {
    throw new Error("A username is required to register.");
  }

  const username = args[0];

  const existingUser = await getUserByName(username);
  if (existingUser) {
    throw new Error(`User '${username}' already exists.`);
  }

  const user = await createUser(username);

  setUser(username);

  console.log(`User '${username}' registered successfully!`);
  console.log(user);
}

export async function handlerReset(cmdName: string, ...args: string[]): Promise<void> {
  try {
    await deleteAllUsers();
    console.log("Database reset successfully! All users have been deleted.");
  } catch (error) {
    throw new Error(`Failed to reset database: ${error instanceof Error ? error.message : error}`);
  }
}

export async function handlerUsers(cmdName: string, ...args: string[]): Promise<void> {
  const allUsers = await getUsers();
  const config = readConfig();
  const currentUser = config.currentUserName;

  for (const user of allUsers) {
    if (user.name === currentUser) {
      console.log(`* ${user.name} (current)`);
    } else {
      console.log(`* ${user.name}`);
    }
  }
}

export async function handlerAgg(cmdName: string, ...args: string[]): Promise<void> {
  if (args.length < 1) {
    throw new Error("Usage: agg <time_between_reqs> (e.g., 1s, 1m)");
  }

  const timeBetweenReqsStr = args[0];
  const timeBetweenRequests = parseDuration(timeBetweenReqsStr);

  const formattedDuration = formatDuration(timeBetweenRequests);
  console.log(`Collecting feeds every ${formattedDuration}`);

  const handleError = (err: unknown) => {
    if (err instanceof Error) {
      console.error(`Scraping error: ${err.message}`);
    } else {
      console.error("Unknown scraping error occurred.");
    }
  };

  scrapeFeeds().catch(handleError);

  const interval = setInterval(() => {
    scrapeFeeds().catch(handleError);
  }, timeBetweenRequests);

  await new Promise<void>((resolve) => {
    process.on("SIGINT", () => {
      console.log("\nShutting down feed aggregator...");
      clearInterval(interval);
      resolve();
      process.exit(0);
    });
  });
}

export function printFeed(feed: Feed, user: User): void {
  console.log(`* ID:          ${feed.id}`);
  console.log(`* Created At:  ${feed.createdAt}`);
  console.log(`* Updated At:  ${feed.updatedAt}`);
  console.log(`* Name:        ${feed.name}`);
  console.log(`* URL:         ${feed.url}`);
  console.log(`* User:        ${user.name}`);
}

export async function handlerAddFeed(
  cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length < 2) {
    throw new Error("Usage: addfeed <name> <url>");
  }

  const [name, url] = args;

  const feed = await createFeed(name, url, user.id);
  const follow = await createFeedFollow(user.id, feed.id);

  printFeed(feed, user);
  console.log(`Feed Name: ${follow.feedName}`);
  console.log(`User Name: ${follow.userName}`);
}

export async function handlerFeeds(cmdName: string, ...args: string[]): Promise<void> {
  const allFeeds = await getFeeds();

  if (allFeeds.length === 0) {
    console.log("No feeds found.");
    return;
  }

  for (const feed of allFeeds) {
    console.log(`* Name: ${feed.name}`);
    console.log(`  URL:  ${feed.url}`);
    console.log(`  User: ${feed.userName}`);
    console.log("---");
  }
}

export async function handlerFollow(
  cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length < 1) {
    throw new Error("Usage: follow <url>");
  }

  const url = args[0];

  const feed = await getFeedByUrl(url);
  if (!feed) {
    throw new Error(`Feed with URL '${url}' not found.`);
  }

  const follow = await createFeedFollow(user.id, feed.id);

  if (!follow) {
    console.log(`You are already following '${feed.name}'!`);
    return;
  }

  console.log(`Feed Name: ${follow.feedName}`);
  console.log(`User Name: ${follow.userName}`);
}

export async function handlerFollowing(
  cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  const follows = await getFeedFollowsForUser(user.id);

  if (follows.length === 0) {
    console.log("Not following any feeds.");
    return;
  }

  for (const follow of follows) {
    console.log(`* ${follow.feedName}`);
  }
}

export function middlewareLoggedIn(handler: UserCommandHandler): CommandHandler {
  return async (cmdName: string, ...args: string[]) => {
    const config = readConfig();

    if (!config.currentUserName) {
      throw new Error("No user currently logged in.");
    }

    const user = await getUserByName(config.currentUserName);
    if (!user) {
      throw new Error(`User '${config.currentUserName}' not found.`);
    }

    await handler(cmdName, user, ...args);
  };
}

export async function handlerUnfollow(
  cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length < 1) {
    throw new Error("Usage: unfollow <url>");
  }

  const url = args[0];
  await deleteFeedFollow(user.id, url);

  console.log(`Successfully unfollowed '${url}'`);
}

export function parseDuration(durationStr: string): number {
  const regex = /^(\d+)(ms|s|m|h)$/;
  const match = durationStr.match(regex);

  if (!match) {
    throw new Error("Invalid duration format. Use e.g. 1s, 1m, 1h, 500ms.");
  }

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case "ms":
      return value;
    case "s":
      return value * 1000;
    case "m":
      return value * 60 * 1000;
    case "h":
      return value * 60 * 60 * 1000;
    default:
      throw new Error("Unknown time unit.");
  }
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  let parts: string[] = [];

  if (hours > 0) {
    parts.push(`${hours}h`);
  }
  if (minutes > 0 || hours > 0) {
    parts.push(`${minutes}m`);
  }
  parts.push(`${seconds}s`);

  return parts.join("");
}

export async function scrapeFeeds() {
  const feed = await getNextFeedToFetch();
  if (!feed) {
    console.log("No feeds found to fetch.");
    return;
  }

  console.log(`Fetching feed '${feed.name}' from ${feed.url}...`);
  await markFeedFetched(feed.id);

  try {
    const rssData = await fetchFeed(feed.url);

    for (const item of rssData.items) {
      let publishedAt: Date | undefined = undefined;
      if (item.pubDate) {
        const parsedDate = new Date(item.pubDate);
        if (!isNaN(parsedDate.getTime())) {
          publishedAt = parsedDate;
        }
      }

      await createPost({
        title: item.title,
        url: item.link,
        description: item.description,
        publishedAt: publishedAt,
        feedId: feed.id,
      });
    }

    console.log(`Saved ${rssData.items.length} posts from '${feed.name}'.`);
  } catch (error) {
    console.error(`Error fetching feed ${feed.name}:`, error);
  }
}

export async function handlerBrowse(
  cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  let limit = 2;

  if (args.length > 0 && args[0]) {
    const parsedLimit = parseInt(args[0], 10);
    if (!isNaN(parsedLimit) && parsedLimit > 0) {
      limit = parsedLimit;
    } else {
      throw new Error("Limit must be a valid positive number.");
    }
  }

  const userPosts = await getPostsForUser(user.id, limit);

  if (userPosts.length === 0) {
    console.log("No posts found for your followed feeds.");
    return;
  }

  console.log(`--- Showing latest ${userPosts.length} posts ---`);
  for (const post of userPosts) {
    console.log(`Title:       ${post.title}`);
    console.log(`Source Feed: ${post.feedId}`);
    console.log(`Published:   ${post.publishedAt ? post.publishedAt.toISOString() : "Unknown"}`);
    console.log(`URL:         ${post.url}`);
    if (post.description) {
      console.log(`Description: ${post.description.substring(0, 100)}...`);
    }
    console.log("-----------------------------------");
  }
}