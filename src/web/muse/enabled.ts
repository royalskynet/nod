export function museEnabled() {
  const query = new URLSearchParams(window.location.search).get('muse') === '1';
  if (query) {
    try {
      window.localStorage.setItem('nod.muse', '1');
    } catch {}
    return true;
  }
  try {
    return window.localStorage.getItem('nod.muse') === '1';
  } catch {
    return false;
  }
}
