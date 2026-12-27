/**
 * DOCVERO analytics helper.
 * Sends a custom event to Vercel Analytics when available.
 * Safe no-op when the analytics script is absent or blocked.
 * Note: custom events may require a Vercel plan that supports them;
 * if not enabled they are simply ignored.
 */
export function trackEvent(name, props) {
  try {
    if (typeof window !== 'undefined' && window.va && typeof window.va.track === 'function') {
      window.va.track(name, props || {});
    }
  } catch (e) {
    // Analytics must never break a tool.
  }
}

export function trackToolDownload(tool) {
  trackEvent('tool_download', { tool });
}

export function trackToolUse(tool) {
  trackEvent('tool_use', { tool });
}
