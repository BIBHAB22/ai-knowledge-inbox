import * as cheerio from "cheerio";
import { AppError } from "../errors.ts";

export interface ExtractedPage {
  title: string;
  content: string;
}

const NON_CONTENT = [
  "script, style, noscript, template, svg, iframe, form, button",
  "nav, [role=navigation], aside, footer, body > header, [hidden], [aria-hidden=true]",
  // Sites mark page chrome they leave out of printouts, such as "From Wikipedia, the free encyclopedia".
  ".noprint, .no-print, .d-print-none",
  // Menus that open on click, such as language pickers.
  "[class*=dropdown]",
].join(", ");
const BLOCKS =
  "p, div, section, article, main, h1, h2, h3, h4, h5, h6, ul, ol, table, blockquote, pre, figure, dl";
const LINES = "li, tr, br, dt, dd";
const MENU_MIN_LINKS = 3;
const MENU_LINK_SHARE = 0.8;

export function extractPage(body: Buffer, contentType: string, url: string): ExtractedPage {
  const isPlainText = /^\s*text\/plain/i.test(contentType);
  const page = isPlainText
    ? { title: "", content: decodeText(body, contentType) }
    : extractHtml(body, contentType);

  const content = tidyWhitespace(page.content);
  if (!content) {
    throw new AppError(
      422,
      "UNSUPPORTED_CONTENT",
      "No readable text was found. The page may need JavaScript to show its content.",
    );
  }
  return { title: page.title.replace(/\s+/g, " ").trim() || url, content };
}

function extractHtml(body: Buffer, contentType: string): ExtractedPage {
  // loadBuffer detects the charset from the header, a BOM or a <meta> tag.
  const $ = cheerio.loadBuffer(body, {
    encoding: { transportLayerEncodingLabel: charsetOf(contentType) },
  });
  const title = $("head title").first().text() || $("h1").first().text();

  $(NON_CONTENT).remove();
  removeLinkMenus($);
  // text() drops tags without a trace, so mark the boundaries the chunker relies on.
  $(BLOCKS).before("\n\n").after("\n\n");
  $(LINES).after("\n");
  $("td, th").after(" ");

  const main = $("main, [role=main]").first();
  const articles = $("article");
  const root = main.length ? main : articles.length === 1 ? articles : $("body");
  return { title, content: root.text() };
}

/** Many menus are not marked up as <nav>. A list that is nearly all link text is one. */
function removeLinkMenus($: cheerio.CheerioAPI): void {
  $("ul, ol").each((_, element) => {
    const list = $(element);
    const links = list.find("a");
    const textLength = list.text().replace(/\s+/g, "").length;
    const linkLength = links.text().replace(/\s+/g, "").length;
    if (links.length >= MENU_MIN_LINKS && linkLength >= textLength * MENU_LINK_SHARE) list.remove();
  });
}

function decodeText(body: Buffer, contentType: string): string {
  try {
    return new TextDecoder(charsetOf(contentType) ?? "utf-8").decode(body);
  } catch {
    return new TextDecoder().decode(body); // Unknown charset label.
  }
}

function charsetOf(contentType: string): string | undefined {
  return /charset="?([^;"\s]+)/i.exec(contentType)?.[1];
}

function tidyWhitespace(text: string): string {
  return text
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
