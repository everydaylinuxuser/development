const http = require("node:http");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const port = Number(process.env.PORT || 3000);
const channelId = "UCoeCb3gO7Tg9hKAUO39fnlg";
const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
const indexPath = path.join(__dirname, "public", "index.html");

function decodeXml(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, code) => {
    if (code[0] === "#") {
      const radix = code[1].toLowerCase() === "x" ? 16 : 10;
      const digits = code.slice(radix === 16 ? 2 : 1);
      const point = Number.parseInt(digits, radix);
      return Number.isFinite(point) ? String.fromCodePoint(point) : entity;
    }

    return {
      amp: "&",
      lt: "<",
      gt: ">",
      quot: '"',
      apos: "'",
    }[code.toLowerCase()];
  });
}

function getTag(entry, tagName) {
  const match = entry.match(new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`));
  return match ? decodeXml(match[1].trim()) : "";
}

function parseVideos(xml) {
  return [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/g)]
    .map(([, entry]) => ({
      id: getTag(entry, "yt:videoId"),
      title: getTag(entry, "title"),
      publishedAt: getTag(entry, "published"),
    }))
    .filter((video) => /^[\w-]{11}$/.test(video.id) && video.title && video.publishedAt)
    .slice(0, 10);
}

async function handleRequest(request, response) {
  if (request.method !== "GET") {
    response.writeHead(405, { Allow: "GET" });
    response.end("Method not allowed");
    return;
  }

  if (request.url === "/api/videos") {
    try {
      const feedResponse = await fetch(feedUrl, { signal: AbortSignal.timeout(10000) });
      if (!feedResponse.ok) {
        throw new Error(`YouTube returned HTTP ${feedResponse.status}`);
      }

      const videos = parseVideos(await feedResponse.text());
      if (videos.length === 0) {
        throw new Error("The channel feed did not contain any videos.");
      }

      response.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=900",
      });
      response.end(JSON.stringify({ videos }));
    } catch (error) {
      console.error("Unable to load the YouTube channel feed:", error.message);
      response.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ error: "Could not load videos from YouTube. Please try again." }));
    }
    return;
  }

  if (request.url === "/" || request.url === "/index.html") {
    try {
      const page = await readFile(indexPath);
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(page);
    } catch (error) {
      console.error("Unable to read the application page:", error.message);
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Application page unavailable.");
    }
    return;
  }

  response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  response.end("Not found");
}

http.createServer(handleRequest).listen(port, "127.0.0.1", () => {
  console.log(`Mr Buntu Video is running at http://127.0.0.1:${port}`);
});
