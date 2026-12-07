export function museEnabled() {
  const param = new URLSearchParams(window.location.search).get('muse');
  return param === '1';
}
