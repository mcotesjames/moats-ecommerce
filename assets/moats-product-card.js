/** MOATS product card (snippets/moats-product-card.liquid). Loaded on every page from layout/theme.liquid. */
import { StandardEvents } from '@shopify/events';
import '@theme/product-form';

/** Card "Add to cart" for single-variant products; Horizon's product form owns the cart request and events. */
class MoatsCardQuickAdd extends HTMLElement {
  #controller;
  #busy = false;
  #timer;
  #button;

  connectedCallback() {
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    this.#button = this.querySelector('[data-featured-add]');
    this.addEventListener('submit', this.#onSubmit, { signal });
    this.addEventListener(StandardEvents.cartLinesUpdate, this.#onCartUpdate, { signal });
    this.addEventListener(StandardEvents.cartError, this.#onError, { signal });
  }

  disconnectedCallback() {
    this.#controller?.abort();
    clearTimeout(this.#timer);
  }

  #onSubmit = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (this.#busy) return;
    this.querySelector('product-form-component').handleSubmit(event);
  };

  #onError = (event) => {
    const error = this.querySelector('[data-featured-error]');
    error.textContent = event.detail?.description || event.error || this.dataset.errorLabel;
    error.hidden = false;
  };

  #onCartUpdate = (event) => {
    if (event.action !== 'add') return;
    this.#busy = true;
    clearTimeout(this.#timer);
    this.querySelector('[data-featured-error]').hidden = true;
    this.removeAttribute('data-added');
    this.#button.disabled = true;
    this.#button.setAttribute('aria-busy', 'true');
    this.querySelector('[data-featured-label]').textContent = this.dataset.loadingLabel;
    event.promise?.then(({ detail }) => {
      if (!this.isConnected) return;
      if (detail?.didError) {
        if (this.querySelector('[data-featured-error]').hidden) this.#onError({});
        return;
      }
      this.setAttribute('data-added', '');
      this.querySelector('[data-featured-label]').textContent = this.dataset.addedLabel;
      this.querySelector('[data-featured-status]').textContent = this.dataset.addedLabel;
      this.#timer = setTimeout(() => {
        this.removeAttribute('data-added');
        this.querySelector('[data-featured-label]').textContent = this.dataset.addLabel;
        this.querySelector('[data-featured-status]').textContent = '';
      }, 1800);
    }).catch(() => {
      if (this.isConnected) this.#onError({});
    }).finally(() => {
      this.#busy = false;
      this.#button.disabled = false;
      this.#button.removeAttribute('aria-busy');
      if (!this.hasAttribute('data-added')) this.querySelector('[data-featured-label]').textContent = this.dataset.addLabel;
    });
  };
}

if (!customElements.get('moats-card-quick-add')) customElements.define('moats-card-quick-add', MoatsCardQuickAdd);

/** Card colour swatches: show that colour's image and open the product page on that colour. */
class MoatsCardSwatches extends HTMLElement {
  #controller;
  connectedCallback() {
    this.#controller = new AbortController();
    this.addEventListener('click', this.#onClick, { signal: this.#controller.signal });
  }
  disconnectedCallback() {
    this.#controller?.abort();
  }
  #onClick = (event) => {
    const swatch = event.target instanceof Element ? event.target.closest('button[data-variant-id]') : null;
    if (!swatch) return;
    event.preventDefault();
    event.stopPropagation();
    for (const button of this.querySelectorAll('button[data-variant-id]')) button.setAttribute('aria-pressed', String(button === swatch));
    const card = this.closest('product-card') ?? this.parentElement;
    this.#showImages(card, swatch);
    // Every product link in the card (Horizon's overlay, image, title, "+ N") opens on the chosen variant.
    for (const link of card.querySelectorAll('a[href]')) {
      const url = new URL(link.href);
      if (url.pathname !== new URL(card.querySelector('.moats-card__image-link').href).pathname) continue;
      url.searchParams.set('variant', swatch.dataset.variantId);
      link.href = url.toString();
    }
  };

  /** Swap to the colour's image: its cut-out (with hover image) when it has one, else its normal photo. */
  #showImages(card, swatch) {
    const link = card.querySelector('.moats-card__image-link');
    const image = link?.querySelector('img.moats-card__image:not(.moats-card__image--hover)');
    if (!link || !image || !swatch.dataset.src) return;
    if (image.getAttribute('src') !== swatch.dataset.src) {
      image.srcset = swatch.dataset.srcset ?? '';
      image.src = swatch.dataset.src;
    }
    link.classList.toggle('moats-card__image-link--cutout', swatch.hasAttribute('data-cutout'));
    let hover = link.querySelector('.moats-card__image--hover');
    if (!swatch.dataset.hoverSrc) {
      hover?.remove();
      return;
    }
    if (!hover) {
      hover = document.createElement('img');
      hover.className = 'moats-card__image moats-card__image--hover';
      hover.alt = '';
      hover.loading = 'lazy';
      hover.decoding = 'async';
      hover.sizes = image.sizes;
      image.after(hover);
    }
    if (hover.getAttribute('src') !== swatch.dataset.hoverSrc) {
      hover.srcset = swatch.dataset.hoverSrcset ?? '';
      hover.src = swatch.dataset.hoverSrc;
    }
  }
}
if (!customElements.get('moats-card-swatches')) customElements.define('moats-card-swatches', MoatsCardSwatches);
