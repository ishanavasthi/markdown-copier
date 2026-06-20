interface PageInfo {
  title: string;
  url: string;
  domain: string;
}

interface ExtractResult {
  markdown?: string;
  error?: string;
}

/** Checks if the URL is a regular web page that supports content scripts. */
function isSupportedUrl(url: string | undefined): boolean {
  if (!url) return false;
  return (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('file://')
  );
}

/** Checks if the error is a "content script not loaded" connection error. */
function isConnectionError(err: unknown): boolean {
  const msg = (err as Error).message || '';
  return (
    msg.includes('Could not establish connection') ||
    msg.includes('Receiving end does not exist') ||
    msg.includes('The message port closed before')
  );
}

/**
 * Sends a message to the content script in the active tab.
 * If the content script isn't loaded (e.g. page was open before extension
 * was installed), it dynamically injects the script and retries.
 */
async function sendMessageToTab(
  tabId: number,
  action: string,
  extra: Record<string, unknown> = {}
): Promise<unknown> {
  try {
    return await chrome.tabs.sendMessage(tabId, { action, ...extra });
  } catch (err) {
    if (isConnectionError(err)) {
      // Content script not present — inject it and retry once.
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['content.js'],
        });
        // Brief delay to let the script initialise.
        await new Promise((r) => setTimeout(r, 150));
        return await chrome.tabs.sendMessage(tabId, { action, ...extra });
      } catch (injectErr) {
        throw new Error(
          'Unable to access this page. Please refresh and try again.'
        );
      }
    }
    throw err;
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const pageInfoEl = document.getElementById('page-info') as HTMLDivElement;
  const btnCopyPage = document.getElementById('btn-copy-page') as HTMLButtonElement;
  const btnCopySelection = document.getElementById('btn-copy-selection') as HTMLButtonElement;
  const previewEl = document.getElementById('preview') as HTMLTextAreaElement;
  const statusEl = document.getElementById('status') as HTMLDivElement;

  function showStatus(msg: string, type: 'success' | 'error' | 'info' = 'info') {
    statusEl.textContent = msg;
    statusEl.className = 'status ' + type;
  }

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab.id || !isSupportedUrl(tab.url)) {
      showStatus(
        'This extension works on regular web pages (http / https). It cannot access Chrome settings, new-tab pages, or the extensions store.',
        'error'
      );
      btnCopyPage.disabled = true;
      return;
    }

    const tabId = tab.id;

    const pageInfo = (await sendMessageToTab(tabId, 'getPageInfo')) as PageInfo;
    pageInfoEl.textContent = `${pageInfo.title} · ${pageInfo.domain}`;

    const selectionCheck = (await sendMessageToTab(tabId, 'checkSelection')) as {
      hasSelection: boolean;
    };
    if (selectionCheck.hasSelection) {
      btnCopySelection.classList.remove('hidden');
    }

    btnCopyPage.addEventListener('click', async () => {
      try {
        btnCopyPage.disabled = true;
        showStatus('Extracting…', 'info');
        const result = (await sendMessageToTab(tabId, 'extractFullPage')) as ExtractResult;
        if (result.error) {
          throw new Error(result.error);
        }
        const markdown = result.markdown || '';
        previewEl.value = markdown;
        await navigator.clipboard.writeText(markdown);
        showStatus('Copied entire page to clipboard!', 'success');
      } catch (err) {
        showStatus('Error: ' + (err as Error).message, 'error');
      } finally {
        btnCopyPage.disabled = false;
      }
    });

    btnCopySelection.addEventListener('click', async () => {
      try {
        btnCopySelection.disabled = true;
        showStatus('Extracting selection…', 'info');
        const result = (await sendMessageToTab(tabId, 'extractSelection')) as ExtractResult;
        if (result.error) {
          throw new Error(result.error);
        }
        const markdown = result.markdown || '';
        previewEl.value = markdown;
        await navigator.clipboard.writeText(markdown);
        showStatus('Copied selection to clipboard!', 'success');
      } catch (err) {
        showStatus('Error: ' + (err as Error).message, 'error');
      } finally {
        btnCopySelection.disabled = false;
      }
    });
  } catch (err) {
    showStatus('Error: ' + (err as Error).message, 'error');
    btnCopyPage.disabled = true;
  }
});
