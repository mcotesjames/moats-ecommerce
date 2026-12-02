// MOATS collection page: auto-submit sorting and "Load more" (the button is a real next-page link without JS).

class MoatsCollection extends HTMLElement {
  #controller;

  connectedCallback() {
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    this.addEventListener('change', this.#onSortChange, { signal });
    this.addEventListener('click', this.#onLoadMore, { signal });
  }

  disconnectedCallback() {
    this.#controller?.abort();
  }

  #onSortChange = (event) => {
    const form = event.target.closest?.('[data-collection-sort]');
    if (form) form.requestSubmit();
  };

  #onLoadMore = async (event) => {
    const link = event.target.closest?.('[data-collection-next]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (link.getAttribute('aria-busy') === 'true') return;

    const label = link.textContent;
    link.setAttribute('aria-busy', 'true');
    link.textContent = link.dataset.loadingLabel;

    try {
      const url = new URL(link.href, window.location.origin);
      url.searchParams.set('section_id', this.dataset.sectionId);
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Server returned ${response.status}`);
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');

      const grid = this.querySelector('[data-collection-grid]');
      const firstNew = page.querySelector('[data-collection-grid]')?.firstElementChild;
      grid.append(...(page.querySelector('[data-collection-grid]')?.children ?? []));
      this.querySelector('moats-featured-products')?.refresh?.();

      // Update the counts and the next page link, or remove the button on the last page.
      const showing = page.querySelector('[data-collection-showing]')?.textContent ?? page.querySelector('.moats-collection__showing--top')?.textContent;
      if (showing) for (const text of this.querySelectorAll('.moats-collection__showing')) text.textContent = showing;
      const next = page.querySelector('[data-collection-next]');
      if (next) {
        link.href = next.getAttribute('href');
        link.textContent = label;
        link.removeAttribute('aria-busy');
      } else {
        this.querySelector('[data-collection-more] [data-collection-next]')?.remove();
      }

      // Keep keyboard users in place: move focus to the first new product.
      firstNew?.querySelector('h3 a')?.focus({ preventScroll: true });
    } catch (error) {
      console.error('Load more failed:', error);
      link.textContent = link.dataset.errorLabel;
      link.removeAttribute('aria-busy');
    }
  };
}

if (!customElements.get('moats-collection')) customElements.define('moats-collection', MoatsCollection);
