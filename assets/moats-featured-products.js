import { StandardEvents } from '@shopify/events';
import '@theme/product-form';

/** Equalize only the details area; changing quick-add content never moves other actions. */
class MoatsFeaturedProducts extends HTMLElement {
  #observer;
  #frame;
  connectedCallback() {
    this.#observer = new ResizeObserver(this.#schedule);
    this.refresh();
  }
  /** Call after adding cards (e.g. collection "Load more") so they join the equal-height measuring. */
  refresh() {
    for (const text of this.querySelectorAll('.moats-featured__details h3, .moats-featured__subtitle')) this.#observer?.observe(text);
    this.#schedule();
  }
  disconnectedCallback() {
    this.#observer?.disconnect();
    cancelAnimationFrame(this.#frame);
  }
  #schedule = () => {
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(() => {
      this.style.setProperty('--moats-featured-details-height', '0px');
      const heights = [...this.querySelectorAll('.moats-featured__details')].map(el => el.getBoundingClientRect().height);
      this.style.setProperty('--moats-featured-details-height', `${Math.max(0, ...heights)}px`);
    });
  };
}
if (!customElements.get('moats-featured-products')) customElements.define('moats-featured-products', MoatsFeaturedProducts);

/** Card "Add to cart" for single-variant products; Horizon's product form owns the cart request and events. */
class MoatsFeaturedCard extends HTMLElement {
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

if (!customElements.get('moats-featured-card')) customElements.define('moats-featured-card', MoatsFeaturedCard);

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
    const image = card.querySelector('.moats-featured__image');
    if (image instanceof HTMLImageElement && swatch.dataset.src && image.getAttribute('src') !== swatch.dataset.src) {
      image.srcset = swatch.dataset.srcset ?? '';
      image.src = swatch.dataset.src;
    }
    // Every product link in the card (Horizon's overlay, image, title, "+ N") opens on the chosen variant.
    for (const link of card.querySelectorAll('a[href]')) {
      const url = new URL(link.href);
      if (url.pathname !== new URL(card.querySelector('.moats-featured__image-link').href).pathname) continue;
      url.searchParams.set('variant', swatch.dataset.variantId);
      link.href = url.toString();
    }
  };
}
if (!customElements.get('moats-card-swatches')) customElements.define('moats-card-swatches', MoatsCardSwatches);
