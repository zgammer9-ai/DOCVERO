/**
 * DOCVERO lazy vendor loader.
 * Heavy libraries (pdf-lib ~513 KB, pdf.js ~313 KB, JSZip ~96 KB)
 * are loaded on demand only by the tools that need them, instead of
 * on every page. Local files first, CDN fallback if a local file fails.
 */

const pending = {};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(script);
  });
}

async function loadWithFallback(key, globalName, localSrc, cdnSrc) {
  if (window[globalName]) return window[globalName];
  if (!pending[key]) {
    pending[key] = (async () => {
      try {
        await loadScript(localSrc);
      } catch (e) {
        // fall through to CDN
      }
      if (!window[globalName] && cdnSrc) {
        await loadScript(cdnSrc);
      }
      if (!window[globalName]) {
        delete pending[key];
        throw new Error(globalName + ' could not be loaded. Please check your connection and try again.');
      }
      return window[globalName];
    })();
  }
  return pending[key];
}

export function loadPdfLib() {
  return loadWithFallback(
    'pdf-lib',
    'PDFLib',
    '/js/vendor/pdf-lib.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'
  );
}

export async function loadPdfJs() {
  const pdfjsLib = await loadWithFallback(
    'pdf-js',
    'pdfjsLib',
    '/js/vendor/pdf.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'
  );
  if (pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/js/vendor/pdf.worker.min.js';
  }
  return pdfjsLib;
}

export function loadJSZip() {
  return loadWithFallback(
    'jszip',
    'JSZip',
    '/js/vendor/jszip.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'
  );
}
