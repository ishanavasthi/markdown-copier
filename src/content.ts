import { extractMainContent } from './utils/readability';
import { convertToMarkdown } from './utils/markdown';
import { findSelectionContainer } from './utils/selection';
import { cleanDom } from './utils/dom-cleaner';

interface PageInfo {
  title: string;
  url: string;
  domain: string;
}

interface ExtractResult {
  markdown?: string;
  error?: string;
}

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  const action = request.action as string;

  if (action === 'getPageInfo') {
    const info: PageInfo = {
      title: document.title,
      url: location.href,
      domain: location.hostname,
    };
    sendResponse(info);
    return true;
  }

  if (action === 'checkSelection') {
    const selection = window.getSelection();
    const hasSelection = !!selection && !selection.isCollapsed;
    sendResponse({ hasSelection });
    return true;
  }

  if (action === 'extractFullPage') {
    try {
      const markdown = extractFullPage();
      sendResponse({ markdown } satisfies ExtractResult);
    } catch (err) {
      sendResponse({ error: (err as Error).message } satisfies ExtractResult);
    }
    return true;
  }

  if (action === 'extractSelection') {
    try {
      const markdown = extractSelection();
      sendResponse({ markdown } satisfies ExtractResult);
    } catch (err) {
      sendResponse({ error: (err as Error).message } satisfies ExtractResult);
    }
    return true;
  }

  return false;
});

function extractFullPage(): string {
  const mainContent = extractMainContent(document);
  const markdown = convertToMarkdown(mainContent, location.href);
  return buildOutput(markdown);
}

function extractSelection(): string {
  const container = findSelectionContainer();
  if (!container) {
    throw new Error('No text selected or container not found.');
  }
  const clone = container.cloneNode(true) as Element;
  cleanDom(clone);
  const markdown = convertToMarkdown(clone, location.href);
  return buildOutput(markdown);
}

function buildOutput(markdown: string): string {
  const timestamp = new Date().toISOString();
  const title = document.title || 'Untitled';
  const url = location.href;
  const domain = location.hostname;

  return [
    '# Page Information',
    '',
    `Title: ${title}`,
    `URL: ${url}`,
    `Domain: ${domain}`,
    `Captured: ${timestamp}`,
    '',
    '---',
    '',
    markdown,
  ].join('\n');
}
