/**
 * A lightweight readability-style extractor that attempts to locate the
 * primary article/content element of a page.
 */

import { cleanDom } from './dom-cleaner';

const POSITIVE_PATTERNS = [
  'article', 'content', 'post', 'text', 'entry', 'main', 'body',
  'story', 'hentry', 'page',
];

const NEGATIVE_PATTERNS = [
  'comment', 'sidebar', 'footer', 'header', 'nav', 'menu', 'breadcrumb',
  'ad', 'advert', 'sharing', 'share', 'meta', 'related', 'recommend',
  'tag', 'author', 'date', 'published', 'category', 'popular',
  'trending', 'widget', 'sponsor', 'cookie', 'popup', 'modal', 'promo',
  'affiliate', 'social', 'consent', 'dialog',
];

export function extractMainContent(doc: Document): Element {
  if (!doc.body) {
    return doc.documentElement;
  }

  // Clone the body so we can mutate freely.
  const clone = doc.body.cloneNode(true) as HTMLElement;
  cleanDom(clone);

  // Quick wins: semantic tags.
  const main = clone.querySelector('main');
  if (main && hasSubstantialText(main)) {
    return main;
  }

  const article = clone.querySelector('article');
  if (article && hasSubstantialText(article)) {
    return article;
  }

  const roleMain = clone.querySelector('[role="main"]');
  if (roleMain && hasSubstantialText(roleMain)) {
    return roleMain;
  }

  // Score-based search.
  const scores = new Map<Element, number>();

  const candidates = clone.querySelectorAll(
    'p, pre, div, article, section, td, li, blockquote, h1, h2, h3, h4, h5, h6'
  );

  for (const candidate of candidates) {
    const text = candidate.textContent || '';
    const textLength = text.trim().length;
    if (textLength < 25) continue;

    // Penalize high link density.
    const links = candidate.querySelectorAll('a');
    let linkLength = 0;
    for (const a of links) {
      linkLength += (a.textContent || '').length;
    }
    const linkDensity = linkLength / (textLength || 1);
    if (linkDensity > 0.3) continue;

    let score = textLength;

    // Class / ID heuristics.
    const classId = `${candidate.className} ${candidate.id}`.toLowerCase();
    for (const p of POSITIVE_PATTERNS) {
      if (classId.includes(p)) score += 50;
    }
    for (const n of NEGATIVE_PATTERNS) {
      if (classId.includes(n)) score -= 50;
    }

    // Tag bonuses.
    const tag = candidate.tagName.toLowerCase();
    if (tag === 'article' || tag === 'section') score += 30;
    if (tag === 'pre') score += 20;
    if (tag === 'blockquote') score += 10;
    if (tag === 'div') score += 5;

    // Propagate score to parent and grandparent.
    addScore(scores, candidate, score);
    if (candidate.parentElement) {
      addScore(scores, candidate.parentElement, score * 0.5);
    }
    if (candidate.parentElement?.parentElement) {
      addScore(scores, candidate.parentElement.parentElement, score * 0.25);
    }
  }

  if (scores.size === 0) {
    return clone;
  }

  let bestElement: Element | null = null;
  let bestScore = -Infinity;
  scores.forEach((score, el) => {
    if (score > bestScore) {
      bestScore = score;
      bestElement = el;
    }
  });

  if (!bestElement || bestScore < 100) {
    return clone;
  }

  return bestElement;
}

function addScore(scores: Map<Element, number>, el: Element, score: number): void {
  if (!el) return;
  scores.set(el, (scores.get(el) || 0) + score);
}

function hasSubstantialText(el: Element): boolean {
  return (el.textContent || '').trim().length > 200;
}
