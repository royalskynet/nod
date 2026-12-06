export function museEnabled() {
  const param = new URLSearchParams(window.location.search).get('muse');
  try {
    if (param === '1') {
      window.localStorage.setItem('nod.muse', '1');
      return true;
    }
    if (param === '0') {
      window.localStorage.setItem('nod.muse', '0');
      return false;
    }
    return window.localStorage.getItem('nod.muse') !== '0';
  } catch {
    return param !== '0';
  }
}
