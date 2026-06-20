/**
 * Removes advertisements, cookie banners, navigation, sidebars, and other
 * non-content elements from a cloned DOM tree before conversion.
 */

const UNWANTED_SELECTORS = [
  // Scripts and styles
  'script',
  'style',
  'noscript',
  'template',
  'iframe',
  'object',
  'embed',
  'canvas',
  'svg',
  'math',

  // Structural chrome
  'nav',
  'header',
  'footer',
  'aside',
  '[role="navigation"]',
  '[role="banner"]',
  '[role="complementary"]',

  // Advertising & monetization
  '.ad',
  '.ads',
  '.advertisement',
  '.advert',
  '.promo',
  '.sponsored',
  '.affiliate',
  '.partner',

  // Interstitials & banners
  '.cookie-banner',
  '.cookie-consent',
  '.consent',
  '.gdpr',
  '.popup',
  '.modal',
  '.overlay',
  '.dialog',
  '.lightbox',

  // Sidebars & widgets
  '.sidebar',
  '.widget',
  '.related',
  '.recommend',
  '.newsletter',
  '.subscribe',
  '.follow',

  // Social & sharing
  '.social',
  '.share',
  '.sharing',

  // Comments
  '.comment',
  '.comments',
  '.disqus',

  // Meta / navigation
  '.breadcrumb',
  '.pagination',
  '.tags',
  '.tag-list',
  '.author-bio',
  '.credit',
  '.copyright',
  '.meta',
  '.date',
  '.published',
  '.category',

  // Hidden elements
  '[aria-hidden="true"]',
  '[hidden]',
  '[style*="display: none"]',
  '[style*="display:none"]',
  '[style*="visibility: hidden"]',
  '[style*="visibility:hidden"]',
];

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

export function cleanDom(root: Element): void {
  // First pass: remove known unwanted elements.
  for (const selector of UNWANTED_SELECTORS) {
    const elements = root.querySelectorAll(selector);
    for (const el of elements) {
      el.remove();
    }
  }

  // Second pass: iteratively remove empty leaf nodes.
  let changed = true;
  while (changed) {
    changed = false;
    const allElements = Array.from(root.querySelectorAll('*'));
    // Remove deepest-first so parents can become empty in the next iteration.
    for (let i = allElements.length - 1; i >= 0; i--) {
      const el = allElements[i];
      if (isRemovableEmpty(el)) {
        el.remove();
        changed = true;
      }
    }
  }
}

function isRemovableEmpty(el: Element): boolean {
  const tag = el.tagName.toLowerCase();

  // Never remove void or meaningful elements even if empty.
  if (VOID_ELEMENTS.has(tag) || tag === 'pre' || tag === 'code') {
    return false;
  }

  // If it has no children, it's safe to remove.
  if (el.childNodes.length === 0) {
    return true;
  }

  // If it contains only whitespace text nodes and no element children.
  if (el.children.length === 0) {
    const text = el.textContent || '';
    if (text.trim() === '') {
      return true;
    }
  }

  return false;
}
