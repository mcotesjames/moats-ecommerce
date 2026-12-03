// "Cookies" opens Shopify's cookie preferences when the privacy banner is available;
// otherwise the link falls through to its href.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('[data-cookie-preferences]');
  if (!link) return;
  const banner = window.privacyBanner;
  if (banner && typeof banner.showPreferences === 'function') {
    event.preventDefault();
    banner.showPreferences();
  }
});
