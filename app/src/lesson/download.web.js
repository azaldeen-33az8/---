/**
 * Web: trigger a download through a temporary <a download>. The API answers /files/... with
 * Content-Disposition: attachment, so even cross-origin (where the download attribute is ignored)
 * the browser saves the file instead of navigating away.
 */
export async function downloadFile(url) {
  if (!url || typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = url;
  a.setAttribute('download', '');
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
