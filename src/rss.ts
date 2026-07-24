import { XMLParser } from "fast-xml-parser";

export interface RSSItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
}

export interface RSSFeed {
  title: string;
  link: string;
  description: string;
  items: RSSItem[];
}

export async function fetchFeed(feedURL: string): Promise<RSSFeed> {
  const response = await fetch(feedURL, {
    headers: {
      "User-Agent": "gator",
    },
  });

  if (!response.ok) {
    throw new Error(`Error on fetch feed: ${response.statusText}`);
  }

  const xmlText = await response.text();

  const parser = new XMLParser({
    processEntities: false,
  });

  const parsed = parser.parse(xmlText);

  const channel = parsed?.rss?.channel;
  if (!channel) {
    throw new Error("Invalid feed format: 'channel' field not found.");
  }

  const title = channel.title;
  const link = channel.link;
  const description = channel.description;

  if (typeof title !== "string" || typeof link !== "string" || typeof description !== "string") {
    throw new Error("Invalid ou missing data.");
  }

  let rawItems: any[] = [];
  if (channel.item) {
    if (Array.isArray(channel.item)) {
      rawItems = channel.item;
    } else if (typeof channel.item === "object") {
      rawItems = [channel.item];
    }
  }

  const items: RSSItem[] = [];

  for (const item of rawItems) {
    if (
      typeof item.title === "string" &&
      typeof item.link === "string" &&
      typeof item.description === "string" &&
      typeof item.pubDate === "string"
    ) {
      items.push({
        title: item.title,
        link: item.link,
        description: item.description,
        pubDate: item.pubDate,
      });
    }
  }

  return {
    title,
    link,
    description,
    items,
  };
}