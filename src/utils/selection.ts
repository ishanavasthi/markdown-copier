/**
 * Identifies the most meaningful DOM container for the user's current
 * text selection.
 */

export function findSelectionContainer(): Element | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }

  const range = selection.getRangeAt(0);
  let container: Node = range.commonAncestorContainer;

  if (container.nodeType === Node.TEXT_NODE) {
    container = container.parentElement;
  }

  if (!container || !(container instanceof Element)) {
    return null;
  }

  const meaningfulTags = [
    'article', 'section', 'main', 'div', 'aside', 'details',
    'figure', 'fieldset', 'td', 'li', 'blockquote', 'pre', 'form',
  ];

  const stopTags = ['body', 'html'];

  let el: Element | null = container as Element;
  while (el && !stopTags.includes(el.tagName.toLowerCase())) {
    const tag = el.tagName.toLowerCase();
    if (meaningfulTags.includes(tag)) {
      const text = el.textContent || '';
      if (text.trim().length > 50) {
        return el;
      }
    }
    el = el.parentElement;
  }

  // Fallback to the immediate ancestor element if no large block is found.
  return container instanceof Element ? container : null;
}
