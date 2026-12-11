// MOATS product page: variant picking, gallery and quantity.
// Horizon's <product-form-component> sends the add-to-cart request and cart events.

import { StandardEvents } from '@shopify/events';
import '@theme/product-form';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

class MoatsProduct extends HTMLElement {
  #controller;
  #variants = [];
  #selection = [];
  #timer;
  #slideObserver;
  #resizeObserver;
  #currentSlide = 0;
  #media = null;

  connectedCallback() {
    this.#controller = new AbortController();
    const { signal } = this.#controller;

    this.#variants = JSON.parse(this.querySelector('[data-product-variants]')?.textContent || '[]');
    const currentId = Number(this.querySelector('[data-variant-input]')?.value);
    const current = this.#variants.find((variant) => variant.id === currentId) ?? this.#variants[0];
    this.#selection = current ? [...current.options] : [];
    this.#media = current?.media ?? null;

    this.addEventListener('click', this.#onClick, { signal });
    this.addEventListener('change', this.#onQuantityChange, { signal });
    this.addEventListener('change', this.#onSelectChange, { signal });
    this.addEventListener(StandardEvents.cartLinesUpdate, this.#onCartUpdate, { signal });
    this.addEventListener(StandardEvents.cartError, this.#onCartError, { signal });

    this.#observeSlides();
    this.#updateQuantityButtons();

    // Open on the selected variant's image, e.g. when the page loads with ?variant=.
    if (this.#media) this.#goToMedia(this.#media, 'instant');
  }

  disconnectedCallback() {
    this.#controller?.abort();
    this.#slideObserver?.disconnect();
    this.#resizeObserver?.disconnect();
    clearTimeout(this.#timer);
  }

  get #currentVariant() {
    return this.#variants.find((variant) => variant.options.every((value, index) => value === this.#selection[index]));
  }

  #onClick = (event) => {
    if (!(event.target instanceof Element)) return;

    const value = event.target.closest('[data-option-value]');
    if (value) {
      const index = Number(value.closest('[data-option-index]').dataset.optionIndex);
      this.#selectOption(index, value.dataset.optionValue);
      return;
    }

    const thumb = event.target.closest('[data-gallery-thumb]');
    if (thumb) {
      this.#goToSlide(Number(thumb.dataset.galleryThumb));
      return;
    }

    const step = event.target.closest('[data-quantity-step]');
    if (step) {
      const input = this.querySelector('[data-quantity-input]');
      input.value = String(Math.max(1, (Number(input.value) || 1) + Number(step.dataset.quantityStep)));
      this.#updateQuantityButtons();
    }
  };

  #onSelectChange = (event) => {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement) || !select.matches('[data-option-select]')) return;
    const index = Number(select.closest('[data-option-index]').dataset.optionIndex);
    this.#selectOption(index, select.value);
  };

  #selectOption(index, value) {
    this.#selection[index] = value;

    // If this combination doesn't exist, keep the new choice and pick the closest valid variant for the rest.
    if (!this.#currentVariant) {
      const fallback =
        this.#variants.find((variant) => variant.available && variant.options[index] === value) ??
        this.#variants.find((variant) => variant.options[index] === value);
      if (fallback) this.#selection = [...fallback.options];
    }

    this.#render();
  }

  #render() {
    const variant = this.#currentVariant;

    // Options: selected state, selected label, and availability given the other choices.
    const isAvailable = (index, value) =>
      this.#variants.some(
        (item) => item.available && item.options[index] === value && item.options.every((choice, at) => at === index || choice === this.#selection[at])
      );

    for (const group of this.querySelectorAll('[data-option-index]')) {
      const index = Number(group.dataset.optionIndex);
      const selectedLabel = group.querySelector('[data-option-selected]');
      if (selectedLabel) selectedLabel.textContent = this.#selection[index] ?? '';

      for (const button of group.querySelectorAll('[data-option-value]')) {
        const value = button.dataset.optionValue;
        button.setAttribute('aria-pressed', String(this.#selection[index] === value));
        button.toggleAttribute('data-unavailable', !isAvailable(index, value));
      }

      const select = group.querySelector('[data-option-select]');
      if (select) {
        // Sold-out values stay selectable (like the buttons) so shoppers can see the state.
        for (const option of select.options) {
          option.textContent = isAvailable(index, option.value) ? option.value : `${option.value} – ${select.dataset.soldOutSuffix}`;
        }
        select.value = this.#selection[index] ?? '';
      }
    }

    // Price, add button and form input.
    const price = this.querySelector('[data-price]');
    const compare = this.querySelector('[data-compare-price]');
    const button = this.querySelector('[data-add-button]');
    const label = this.querySelector('[data-add-text]');
    const input = this.querySelector('[data-variant-input]');

    if (variant) {
      price.textContent = variant.price;
      compare.textContent = variant.compare ?? '';
      compare.hidden = !variant.compare;
      input.value = String(variant.id);
      button.disabled = !variant.available;
      label.textContent = variant.available ? `${this.dataset.addLabel} · ${variant.price}` : this.dataset.soldOutLabel;
      this.#updateUrl(variant.id);
      // Only move the gallery when the variant shows a different image (sizes often share one).
      if (variant.media && variant.media !== this.#media) this.#goToMedia(variant.media);
      this.#media = variant.media ?? this.#media;
    } else {
      button.disabled = true;
      label.textContent = this.dataset.unavailableLabel;
    }

    this.querySelector('[data-add-error]').hidden = true;
  }

  #updateUrl(variantId) {
    const url = new URL(window.location.href);
    url.searchParams.set('variant', String(variantId));
    window.history.replaceState(window.history.state, '', url);
  }

  /* Gallery */

  #slides() {
    return [...this.querySelectorAll('.moats-pdp__slide')];
  }

  #goToMedia(mediaId, behavior) {
    const index = this.#slides().findIndex((slide) => slide.dataset.mediaId === String(mediaId));
    if (index >= 0) this.#goToSlide(index, behavior);
  }

  #goToSlide(index, behavior = reducedMotion() ? 'instant' : 'smooth') {
    const track = this.querySelector('[data-gallery-track]');
    const slide = this.#slides()[index];
    if (!track || !slide) return;
    track.scrollTo({ left: slide.offsetLeft - track.offsetLeft, behavior });
    this.#setCurrentSlide(index);
  }

  #setCurrentSlide(index) {
    this.#currentSlide = index;
    const current = this.querySelector('[data-gallery-current]');
    if (current) current.textContent = String(index + 1);
    for (const thumb of this.querySelectorAll('[data-gallery-thumb]')) {
      const active = Number(thumb.dataset.galleryThumb) === index;
      thumb.setAttribute('aria-current', String(active));
      if (active) this.#revealThumb(thumb);
    }
  }

  // Scroll only the thumbnail strip (never the page) so the active thumbnail is visible.
  #revealThumb(thumb) {
    const strip = thumb.parentElement;
    const vertical = strip.scrollHeight > strip.clientHeight;
    const start = vertical ? thumb.offsetTop - strip.offsetTop : thumb.offsetLeft - strip.offsetLeft;
    const size = vertical ? thumb.offsetHeight : thumb.offsetWidth;
    const view = vertical ? strip.clientHeight : strip.clientWidth;
    const scroll = vertical ? strip.scrollTop : strip.scrollLeft;
    let target = scroll;
    if (start < scroll) target = start;
    else if (start + size > scroll + view) target = start + size - view;
    if (target !== scroll) strip.scrollTo({ [vertical ? 'top' : 'left']: target, behavior: reducedMotion() ? 'instant' : 'smooth' });
  }

  #observeSlides() {
    const track = this.querySelector('[data-gallery-track]');
    if (!track || this.#slides().length < 2) return;
    this.#slideObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) this.#setCurrentSlide(Number(entry.target.dataset.index));
        }
      },
      { root: track, threshold: 0.6 }
    );
    this.#slides().forEach((slide) => this.#slideObserver.observe(slide));

    // Slides change width on resize or rotation; keep the current slide in view instead of the old pixel offset.
    this.#resizeObserver = new ResizeObserver(() => {
      const slide = this.#slides()[this.#currentSlide];
      if (slide) track.scrollTo({ left: slide.offsetLeft - track.offsetLeft, behavior: 'instant' });
    });
    this.#resizeObserver.observe(track);
  }

  /* Quantity */

  #onQuantityChange = (event) => {
    if (!event.target.matches?.('[data-quantity-input]')) return;
    event.target.value = String(Math.max(1, Math.floor(Number(event.target.value) || 1)));
    this.#updateQuantityButtons();
  };

  #updateQuantityButtons() {
    const input = this.querySelector('[data-quantity-input]');
    const minus = this.querySelector('[data-quantity-step="-1"]');
    if (input && minus) minus.disabled = Number(input.value) <= 1;
  }

  /* Add to cart feedback */

  #onCartUpdate = (event) => {
    if (event.action !== 'add') return;
    const button = this.querySelector('[data-add-button]');
    const label = this.querySelector('[data-add-text]');
    clearTimeout(this.#timer);
    this.removeAttribute('data-added');
    this.querySelector('[data-add-error]').hidden = true;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    label.textContent = this.dataset.loadingLabel;

    event.promise
      ?.then(({ detail } = {}) => {
        if (!this.isConnected || detail?.didError) return;
        this.setAttribute('data-added', '');
        label.textContent = this.dataset.addedLabel;
        this.#timer = setTimeout(() => {
          this.removeAttribute('data-added');
          this.#render();
        }, 1800);
      })
      .catch(() => this.#onCartError({}))
      .finally(() => {
        button.removeAttribute('aria-busy');
        if (!this.hasAttribute('data-added')) this.#render();
        else button.disabled = false;
      });
  };

  #onCartError = (event) => {
    const error = this.querySelector('[data-add-error]');
    error.textContent = event.detail?.description || event.error || this.dataset.errorLabel;
    error.hidden = false;
  };
}

if (!customElements.get('moats-product')) customElements.define('moats-product', MoatsProduct);
