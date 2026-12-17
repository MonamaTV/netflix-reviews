import figtree from '@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2?inline';

/**
 * Chrome ignores @font-face inside a shadow root, so the font is registered on the page, under our
 * own name. It's built from bytes rather than a URL so that Netflix's CSP can't block it.
 */
export function loadFont() {
  const base64 = figtree.slice(figtree.indexOf(',') + 1);
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  document.fonts.add(new FontFace('Second Screen Sans', bytes, { weight: '300 900' }));
}
