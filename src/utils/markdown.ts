/**
 * HTML-to-Markdown conversion engine optimized for LLM readability.
 * Uses a lightweight AST to ensure correct escaping and whitespace.
 */

interface TextNode { type: 'text'; value: string; }
interface LinkNode { type: 'link'; href: string; children: InlineNode[]; }
interface ImageNode { type: 'image'; alt: string; src: string; }
interface EmphasisNode { type: 'emphasis'; children: InlineNode[]; }
interface StrongNode { type: 'strong'; children: InlineNode[]; }
interface StrikeNode { type: 'strike'; children: InlineNode[]; }
interface InlineCodeNode { type: 'inlineCode'; value: string; }
interface BreakNode { type: 'break'; }

type InlineNode = TextNode | LinkNode | ImageNode | EmphasisNode | StrongNode | StrikeNode | InlineCodeNode | BreakNode;

interface HeadingNode { type: 'heading'; level: number; children: InlineNode[]; }
interface ParagraphNode { type: 'paragraph'; children: InlineNode[]; }
interface CodeBlockNode { type: 'codeBlock'; language: string; value: string; }
interface BlockquoteNode { type: 'blockquote'; children: BlockNode[]; }
interface ListNode { type: 'list'; ordered: boolean; items: ListItemNode[]; }
interface ListItemNode { type: 'listItem'; children: BlockNode[]; }
interface TableNode { type: 'table'; header: TableRowNode | null; rows: TableRowNode[]; }
interface TableRowNode { type: 'tableRow'; cells: TableCellNode[]; }
interface TableCellNode { type: 'tableCell'; header: boolean; children: InlineNode[]; }
interface HrNode { type: 'hr'; }

type BlockNode = HeadingNode | ParagraphNode | CodeBlockNode | BlockquoteNode | ListNode | TableNode | HrNode;

const BLOCK_TAGS = new Set([
  'div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'blockquote', 'pre', 'table', 'figure',
  'figcaption', 'article', 'section', 'aside', 'header',
  'footer', 'nav', 'main', 'hr', 'dl', 'dt', 'dd',
  'details', 'summary',
]);

export function convertToMarkdown(element: Element, baseUrl: string): string {
  const blocks = domToBlocks(element, baseUrl);
  return renderBlocks(blocks).trim();
}

/* ------------------------------------------------------------------ */
/*  Parsing                                                           */
/* ------------------------------------------------------------------ */

function domToBlocks(element: Element, baseUrl: string): BlockNode[] {
  const blocks: BlockNode[] = [];
  let inlineBuffer: InlineNode[] = [];

  function flushParagraph() {
    const normalized = normalizeInlines(inlineBuffer);
    if (normalized.length > 0) {
      blocks.push({ type: 'paragraph', children: normalized });
    }
    inlineBuffer = [];
  }

  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      inlineBuffer.push(...parseInlineText(child as Text, baseUrl));
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as Element;
      const tag = el.tagName.toLowerCase();

      if (BLOCK_TAGS.has(tag)) {
        flushParagraph();
        blocks.push(...parseBlockElement(el, baseUrl));
      } else {
        inlineBuffer.push(...parseInlineElement(el, baseUrl));
      }
    }
  }

  flushParagraph();
  return blocks;
}

function parseBlockElement(el: Element, baseUrl: string): BlockNode[] {
  const tag = el.tagName.toLowerCase();

  switch (tag) {
    case 'h1': return [{ type: 'heading', level: 1, children: normalizeInlines(parseInlineChildren(el, baseUrl)) }];
    case 'h2': return [{ type: 'heading', level: 2, children: normalizeInlines(parseInlineChildren(el, baseUrl)) }];
    case 'h3': return [{ type: 'heading', level: 3, children: normalizeInlines(parseInlineChildren(el, baseUrl)) }];
    case 'h4': return [{ type: 'heading', level: 4, children: normalizeInlines(parseInlineChildren(el, baseUrl)) }];
    case 'h5': return [{ type: 'heading', level: 5, children: normalizeInlines(parseInlineChildren(el, baseUrl)) }];
    case 'h6': return [{ type: 'heading', level: 6, children: normalizeInlines(parseInlineChildren(el, baseUrl)) }];
    case 'p': return [{ type: 'paragraph', children: normalizeInlines(parseInlineChildren(el, baseUrl)) }];
    case 'blockquote': return [{ type: 'blockquote', children: domToBlocks(el, baseUrl) }];
    case 'ul': return [parseList(el, baseUrl, false)];
    case 'ol': return [parseList(el, baseUrl, true)];
    case 'pre': return [parsePre(el, baseUrl)];
    case 'table': return [parseTable(el, baseUrl)];
    case 'hr': return [{ type: 'hr' }];
    case 'figure': {
      const img = el.querySelector('img');
      const figcaption = el.querySelector('figcaption');
      if (img) {
        const alt = figcaption ? getTextContent(figcaption) : (img.getAttribute('alt') || '');
        const src = resolveUrl(img.getAttribute('src') || '', baseUrl);
        return [{ type: 'paragraph', children: [{ type: 'image', alt, src }] }];
      }
      return domToBlocks(el, baseUrl);
    }
    case 'div':
    case 'article':
    case 'section':
    case 'main':
    case 'aside':
    case 'figcaption':
    case 'details':
    case 'summary':
    case 'header':
    case 'footer':
    case 'nav':
    case 'dt':
    case 'dd':
    case 'dl':
      return domToBlocks(el, baseUrl);
    default:
      return domToBlocks(el, baseUrl);
  }
}

function parseList(el: Element, baseUrl: string, ordered: boolean): ListNode {
  const items: ListItemNode[] = [];
  for (const child of Array.from(el.children)) {
    if (child.tagName.toLowerCase() === 'li') {
      items.push({ type: 'listItem', children: domToBlocks(child, baseUrl) });
    }
  }
  return { type: 'list', ordered, items };
}

function parsePre(el: Element, baseUrl: string): CodeBlockNode {
  const code = el.querySelector('code');
  let language = '';
  if (code) {
    const className = code.className || '';
    const m = className.match(/(?:language|lang)-(\w+)|(?:^|\s)hljs\s+(\w+)(?:\s|$)/);
    if (m) {
      language = m[1] || m[2] || '';
    }
  }
  const content = code ? getRawText(code) : getRawText(el);
  return { type: 'codeBlock', language, value: content.trimEnd() };
}

function parseTable(el: Element, baseUrl: string): TableNode {
  let header: TableRowNode | null = null;
  const rows: TableRowNode[] = [];

  const thead = el.querySelector('thead');
  const tbody = el.querySelector('tbody');

  if (thead) {
    const firstRow = thead.querySelector('tr');
    if (firstRow) {
      header = parseTableRow(firstRow, baseUrl, true);
    }
  }

  const bodyRows = tbody ? tbody.querySelectorAll('tr') : el.querySelectorAll('tr');
  for (const row of bodyRows) {
    const isHeader = !header && row.parentElement?.tagName.toLowerCase() === 'thead';
    const parsed = parseTableRow(row, baseUrl, isHeader);
    if (isHeader) {
      header = parsed;
    } else {
      rows.push(parsed);
    }
  }

  return { type: 'table', header, rows };
}

function parseTableRow(el: Element, baseUrl: string, isHeader: boolean): TableRowNode {
  const cells: TableCellNode[] = [];
  for (const child of Array.from(el.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'th' || tag === 'td') {
      cells.push({
        type: 'tableCell',
        header: tag === 'th',
        children: normalizeInlines(parseInlineChildren(child, baseUrl)),
      });
    }
  }
  return { type: 'tableRow', cells };
}

/* ------------------------------------------------------------------ */
/*  Inline parsing                                                    */
/* ------------------------------------------------------------------ */

function parseInlineChildren(el: Element, baseUrl: string): InlineNode[] {
  const result: InlineNode[] = [];
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      result.push(...parseInlineText(child as Text, baseUrl));
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      result.push(...parseInlineElement(child as Element, baseUrl));
    }
  }
  return result;
}

function parseInlineText(node: Text, _baseUrl: string): InlineNode[] {
  return [{ type: 'text', value: node.textContent || '' }];
}

function parseInlineElement(el: Element, baseUrl: string): InlineNode[] {
  const tag = el.tagName.toLowerCase();

  switch (tag) {
    case 'a': {
      const href = resolveUrl(el.getAttribute('href') || '', baseUrl);
      return [{ type: 'link', href, children: parseInlineChildren(el, baseUrl) }];
    }
    case 'strong':
    case 'b':
      return [{ type: 'strong', children: parseInlineChildren(el, baseUrl) }];
    case 'em':
    case 'i':
      return [{ type: 'emphasis', children: parseInlineChildren(el, baseUrl) }];
    case 's':
    case 'del':
    case 'strike':
      return [{ type: 'strike', children: parseInlineChildren(el, baseUrl) }];
    case 'code':
      return [{ type: 'inlineCode', value: getTextContent(el) }];
    case 'img': {
      const alt = el.getAttribute('alt') || '';
      const src = resolveUrl(el.getAttribute('src') || '', baseUrl);
      return [{ type: 'image', alt, src }];
    }
    case 'br':
      return [{ type: 'break' }];
    case 'span':
    case 'sup':
    case 'sub':
    case 'abbr':
    case 'small':
    case 'label':
    case 'time':
    case 'wbr':
    case 'mark':
    case 'cite':
    case 'dfn':
    case 'kbd':
    case 'samp':
    case 'var':
      return parseInlineChildren(el, baseUrl);
    default:
      return parseInlineChildren(el, baseUrl);
  }
}

function normalizeInlines(nodes: InlineNode[]): InlineNode[] {
  const result: InlineNode[] = [];

  for (const node of nodes) {
    if (node.type === 'text') {
      let value = node.value.replace(/\s+/g, ' ');
      if (value === '') continue;

      if (result.length > 0 && result[result.length - 1].type === 'text') {
        result[result.length - 1].value += value;
      } else {
        result.push({ type: 'text', value });
      }
    } else {
      result.push(node);
    }
  }

  // Trim leading / trailing space from the sequence.
  if (result.length > 0 && result[0].type === 'text') {
    result[0].value = result[0].value.trimStart();
  }
  if (result.length > 0 && result[result.length - 1].type === 'text') {
    result[result.length - 1].value = result[result.length - 1].value.trimEnd();
  }

  // Remove any empty text nodes created by trimming.
  return result.filter(n => !(n.type === 'text' && n.value === ''));
}

/* ------------------------------------------------------------------ */
/*  Rendering                                                         */
/* ------------------------------------------------------------------ */

function renderBlocks(blocks: BlockNode[], depth: number = 0): string {
  return blocks.map(b => renderBlock(b, depth)).join('\n\n');
}

function renderBlock(block: BlockNode, depth: number): string {
  switch (block.type) {
    case 'heading':
      return '#'.repeat(block.level) + ' ' + renderInlines(block.children);
    case 'paragraph':
      return renderInlines(block.children);
    case 'codeBlock':
      return `\`\`\`${block.language}\n${block.value}\n\`\`\``;
    case 'blockquote':
      return renderBlocks(block.children, depth)
        .split('\n')
        .map(line => (line === '' ? '>' : '> ' + line))
        .join('\n');
    case 'list':
      return renderList(block, depth);
    case 'table':
      return renderTable(block);
    case 'hr':
      return '---';
  }
}

function renderInlines(nodes: InlineNode[]): string {
  return nodes.map(n => renderInline(n)).join('');
}

function renderInline(node: InlineNode): string {
  switch (node.type) {
    case 'text':
      return escapeMarkdownText(node.value);
    case 'link': {
      const safeHref = node.href.includes(' ') || node.href.includes('(') || node.href.includes(')')
        ? `<${node.href}>`
        : node.href;
      return `[${renderInlines(node.children)}](${safeHref})`;
    }
    case 'image': {
      const safeSrc = node.src.includes(' ') || node.src.includes('(') || node.src.includes(')')
        ? `<${node.src}>`
        : node.src;
      return `![${node.alt}](${safeSrc})`;
    }
    case 'emphasis':
      return `*${renderInlines(node.children)}*`;
    case 'strong':
      return `**${renderInlines(node.children)}**`;
    case 'strike':
      return `~~${renderInlines(node.children)}~~`;
    case 'inlineCode':
      return `\`${escapeBackticks(node.value)}\``;
    case 'break':
      return '\n';
  }
}

function renderList(list: ListNode, depth: number): string {
  const indent = '  '.repeat(depth);
  return list.items
    .map((item, index) => {
      const marker = list.ordered ? `${index + 1}. ` : '- ';
      const content = renderBlocks(item.children, depth + 1);
      const lines = content.split('\n');
      let result = indent + marker + lines[0];
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (line === '') {
          result += '\n';
        } else if (line.startsWith('  ')) {
          result += '\n' + line;
        } else {
          result += '\n' + indent + '  ' + line;
        }
      }
      return result;
    })
    .join('\n');
}

function renderTable(table: TableNode): string {
  let header = table.header;
  if (!header && table.rows.length > 0) {
    const maxCols = Math.max(...table.rows.map(r => r.cells.length));
    header = {
      type: 'tableRow',
      cells: Array.from({ length: maxCols }, () => ({
        type: 'tableCell' as const,
        header: true,
        children: [] as InlineNode[],
      })),
    };
  }

  const allRows = header ? [header, ...table.rows] : table.rows;
  if (allRows.length === 0) return '';

  let maxCols = 0;
  for (const row of allRows) {
    if (row.cells.length > maxCols) maxCols = row.cells.length;
  }

  const rows: string[] = [];
  for (const row of allRows) {
    const cells = row.cells.map(c => {
      const text = renderInlines(c.children).trim().replace(/\|/g, '\\|').replace(/\n/g, ' ');
      return text;
    });
    while (cells.length < maxCols) cells.push('');
    rows.push('| ' + cells.join(' | ') + ' |');
  }

  // Insert separator after header.
  if (header) {
    const sep = Array.from({ length: maxCols }, () => '---');
    rows.splice(1, 0, '| ' + sep.join(' | ') + ' |');
  }

  return rows.join('\n');
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function getTextContent(el: Element): string {
  return el.textContent || '';
}

function getRawText(el: Element): string {
  let text = '';
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      text += child.textContent;
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const tag = (child as Element).tagName.toLowerCase();
      if (tag === 'br') {
        text += '\n';
      } else {
        text += getRawText(child as Element);
      }
    }
  }
  return text;
}

function resolveUrl(href: string, base: string): string {
  if (!href) return '';
  if (href.startsWith('#')) return href;
  try {
    return new URL(href, base).href;
  } catch {
    return href;
  }
}

function escapeMarkdownText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\*/g, '\\*')
    .replace(/_/g, '\\_')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/</g, '\\<')
    .replace(/>/g, '\\>');
}

function escapeBackticks(text: string): string {
  if (!text.includes('`')) return text;
  const maxTicks = Math.max(...(text.match(/`+/g) || ['']).map(s => s.length));
  const ticks = '`'.repeat(maxTicks + 1);
  return `${ticks}${text}${ticks}`;
}
