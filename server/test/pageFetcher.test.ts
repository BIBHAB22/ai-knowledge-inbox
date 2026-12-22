import { describe, expect, it } from "vitest";
import { createPageFetcher } from "../src/ingestion/pageFetcher.ts";
import { isPublicAddress } from "../src/ingestion/safeAgent.ts";
import { startServer } from "./helpers.ts";

const fetchLocalPage = createPageFetcher({ allowPrivateAddresses: true, timeoutMs: 300 });

describe("page extraction", () => {
  it("keeps the title and readable text, with paragraphs separated", async () => {
    const url = await startServer((_req, res) => {
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.end(`<html><head><title>My  Page</title><style>p{}</style></head><body>
        <nav>Menu</nav><main><h1>Heading</h1><p>One <b>bold</b> café.</p><p>Two.</p>
        <script>alert(1)</script></main><footer>Legal</footer></body></html>`);
    });
    expect(await fetchLocalPage(url)).toEqual({
      title: "My Page",
      content: "Heading\n\nOne bold café.\n\nTwo.",
    });
  });

  it("drops link menus but keeps lists that contain links", async () => {
    const item = (text: string) => `<li><a href="/">${text}</a></li>`;
    const url = await startServer((_req, res) => {
      res.setHeader("content-type", "text/html");
      res.end(`<title>T</title><ul>${item("Deutsch")}${item("Polski")}${item("Suomi")}</ul>
        <ul><li>Read <a href="/">this</a> before you start</li><li>Then rest</li></ul>`);
    });
    expect((await fetchLocalPage(url)).content).toBe("Read this before you start\nThen rest");
  });

  it("drops page chrome marked as not for print, and dropdown menus", async () => {
    const url = await startServer((_req, res) => {
      res.setHeader("content-type", "text/html");
      res.end(`<title>T</title><main><div class="vector-dropdown"><span>Edit links</span></div>
        <div class="noprint">From Wikipedia, the free encyclopedia</div><p>Otters are mammals.</p></main>`);
    });
    expect((await fetchLocalPage(url)).content).toBe("Otters are mammals.");
  });

  it("follows redirects", async () => {
    const url = await startServer((req, res) => {
      if (req.url === "/old") return void res.writeHead(302, { location: "/new" }).end();
      res.writeHead(200, { "content-type": "text/plain" }).end("moved here");
    });
    expect((await fetchLocalPage(`${url}/old`)).content).toBe("moved here");
  });
});

describe("page failures", () => {
  it.each([
    ["an error status", 404, "text/html", "x", { status: 502, code: "URL_FETCH_FAILED" }],
    ["a PDF", 200, "application/pdf", "x", { status: 422, code: "UNSUPPORTED_CONTENT" }],
    ["an empty page", 200, "text/html", "<div id=root></div>", { status: 422, code: "UNSUPPORTED_CONTENT" }],
    ["a huge page", 200, "text/html", "x".repeat(6_000_000), { status: 422, code: "UNSUPPORTED_CONTENT" }],
  ])("rejects %s", async (_name, status, contentType, body, expected) => {
    const url = await startServer((_req, res) => {
      res.writeHead(status, { "content-type": contentType }).end(body);
    });
    await expect(fetchLocalPage(url)).rejects.toMatchObject(expected);
  });

  it("times out when the body never finishes", async () => {
    const url = await startServer((_req, res) => {
      res.writeHead(200, { "content-type": "text/html" }).write("<p>partial");
    });
    await expect(fetchLocalPage(url)).rejects.toMatchObject({ status: 504, code: "URL_FETCH_TIMEOUT" });
  });

  it("reports an unreachable host", async () => {
    await expect(fetchLocalPage("http://127.0.0.1:1")).rejects.toMatchObject({
      status: 502,
      code: "URL_FETCH_FAILED",
    });
  });
});

describe("SSRF protection", () => {
  const fetchPage = createPageFetcher({ timeoutMs: 2000 });

  it.each([
    "http://127.0.0.1/",
    "http://localhost/",
    "http://2130706433/",
    "http://169.254.169.254/latest/meta-data",
    "http://10.0.0.1/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
  ])("blocks %s", async (url) => {
    await expect(fetchPage(url)).rejects.toMatchObject({ status: 422, code: "URL_NOT_ALLOWED" });
  });

  it("allows public addresses", () => {
    expect(isPublicAddress("93.184.215.14")).toBe(true);
    expect(isPublicAddress("2606:4700::1111")).toBe(true);
  });
});
