import { StandardEvents } from '@shopify/events';
import '@theme/product-form';

/** Equalize only the details area; changing quick-add content never moves other actions. */
class MoatsFeaturedProducts extends HTMLElement {
  #observer;
  #frame;
  connectedCallback() {
    this.#observer = new ResizeObserver(this.#schedule);
    for (const text of this.querySelectorAll('.moats-featured__details h3, .moats-featured__subtitle')) this.#observer.observe(text);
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

/** Inline option selection; Horizon's product form owns the cart request and events. */
class MoatsFeaturedCard extends HTMLElement {
  #controller;
  #variants = [];
  #selection = [];
  #busy = false;
  #timer;
  #button;
  #selector;
  #form;

  connectedCallback() {
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    this.#variants = JSON.parse(this.querySelector('[data-featured-variants]').textContent);
    this.#button = this.querySelector('[data-featured-add]');
    this.#selector = this.querySelector('[data-featured-selector]');
    this.#form = this.querySelector('form');
    this.querySelector('[data-native-selector]')?.setAttribute('hidden', '');
    const select = this.querySelector('select[name="id"]');
    if (select) select.required = false;
    if (this.#selector) {
      this.#button.setAttribute('aria-controls', this.#selector.id);
      this.#button.setAttribute('aria-expanded', 'false');
    }
    this.#resetSelection();
    this.addEventListener('submit', this.#onSubmit, { signal });
    this.addEventListener('click', this.#onClick, { signal });
    this.addEventListener('keydown', this.#onKeyDown, { signal });
    this.addEventListener('scroll', this.#updateCarousels, { signal, capture: true });
    window.addEventListener('resize', this.#updateCarousels, { signal });
    this.addEventListener(StandardEvents.cartLinesUpdate, this.#onCartUpdate, { signal });
    this.addEventListener(StandardEvents.cartError, this.#onError, { signal });
  }

  disconnectedCallback() {
    this.#controller?.abort();
    clearTimeout(this.#timer);
  }

  #resetSelection() {
    this.#selection = (this.#variants[0]?.options ?? []).map((_, index) => {
      const values = new Set(this.#variants.map((variant) => variant.options[index]));
      return values.size === 1 ? [...values][0] : null;
    });
    this.#updateOptions();
  }

  #updateOptions() {
    for (const field of this.querySelectorAll('[data-option-index]')) {
      const index = Number(field.dataset.optionIndex);
      for (const button of field.querySelectorAll('[data-option-value]')) {
        const value = button.dataset.optionValue;
        button.setAttribute('aria-pressed', String(this.#selection[index] === value));
        // Earlier choices constrain later options; changing colour can reset size.
        button.disabled = this.#busy || !this.#variants.some((variant) => variant.available && variant.options[index] === value && this.#selection.every((choice, at) => at >= index || choice === null || variant.options[at] === choice));
      }
    }
  }

  #onSubmit = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (this.#busy) {
      return;
    }
    if (this.#selector && this.#selection.includes(null)) {
      event.preventDefault();
      event.stopPropagation();
      this.#openSelector();
      return;
    }
    this.querySelector('product-form-component').handleSubmit(event);
  };

  #openSelector() {
    this.#button.hidden = true;
    this.#selector.hidden = false;
    this.#button.setAttribute('aria-expanded', 'true');
    const field = this.#selector.querySelector(`[data-option-index="${this.#selection.indexOf(null)}"]`);
    (field ?? this.#selector).querySelector('[data-option-value]:not(:disabled)')?.focus();
    requestAnimationFrame(this.#updateCarousels);
  }

  #updateCarousels = () => {
    for (const carousel of this.querySelectorAll('[data-option-carousel]')) {
      const track = carousel.querySelector('.moats-featured__options');
      const offset = Math.abs(track.scrollLeft);
      carousel.querySelector('[data-option-scroll="-1"]').disabled = offset < 1;
      carousel.querySelector('[data-option-scroll="1"]').disabled = offset >= track.scrollWidth - track.clientWidth - 1;
    }
  };

  #closeSelector() {
    this.#button.hidden = false;
    if (!this.#selector) return;
    this.#selector.hidden = true;
    this.#button.setAttribute('aria-expanded', 'false');
  }

  #onClick = (event) => {
    if (!(event.target instanceof Element)) return;
    const arrow = event.target.closest('[data-option-scroll]');
    if (arrow?.dataset.optionScroll !== undefined) {
      const track = arrow.closest('[data-option-carousel]').querySelector('.moats-featured__options');
      const direction = getComputedStyle(track).direction === 'rtl' ? -1 : 1;
      track.scrollBy({ left: Number(arrow.dataset.optionScroll) * direction * track.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      return;
    }
    const option = event.target.closest('[data-option-value]');
    if (option && !this.#busy) {
      const index = Number(option.closest('[data-option-index]').dataset.optionIndex);
      this.#selection[index] = option.dataset.optionValue;
      for (let at = index + 1; at < this.#selection.length; at++) {
        if (!this.#variants.some((variant) => variant.available && this.#selection.every((choice, i) => i > at || choice === null || variant.options[i] === choice))) this.#selection[at] = null;
      }
      this.#updateOptions();
      if (this.#selection.includes(null)) {
        this.#openSelector();
        return;
      }
      const variant = this.#variants.find((item) => item.available && item.options.every((value, at) => value === this.#selection[at]));
      if (!variant) return;
      this.#form.elements.namedItem('id').value = variant.id;
      this.closest('product-card').querySelector('[data-featured-price]').textContent = variant.price;
      this.#form.requestSubmit();
    } else if (event.target.closest('[data-featured-cancel]') && !this.#busy) {
      this.#resetSelection();
      this.#closeSelector();
      this.#button.focus();
    }
  };

  #onKeyDown = (event) => {
    if (event.key === 'Escape' && this.#selector && !this.#selector.hidden && !this.#busy) {
      event.preventDefault();
      event.stopPropagation();
      this.#resetSelection();
      this.#closeSelector();
      this.#button.focus();
    }
  };

  #onError = (event) => {
    const error = this.querySelector('[data-featured-error]');
    error.textContent = event.detail?.description || event.error || this.dataset.errorLabel;
    error.hidden = false;
  };

  #onCartUpdate = (event) => {
    if (event.action !== 'add') return;
    const restoreFocus = this.#selector?.contains(document.activeElement);
    this.#closeSelector();
    this.#busy = true;
    clearTimeout(this.#timer);
    this.querySelector('[data-featured-error]').hidden = true;
    this.removeAttribute('data-added');
    this.#button.disabled = true;
    this.#button.setAttribute('aria-busy', 'true');
    this.querySelector('[data-featured-label]').textContent = this.dataset.loadingLabel;
    this.#updateOptions();
    event.promise?.then(({ detail }) => {
      if (!this.isConnected) return;
      if (detail?.didError) {
        if (this.querySelector('[data-featured-error]').hidden) this.#onError({});
        return;
      }
      this.#closeSelector();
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
      if (restoreFocus && this.isConnected) this.#button.focus();
      if (!this.hasAttribute('data-added')) this.querySelector('[data-featured-label]').textContent = this.dataset.addLabel;
      this.#resetSelection();
    });
  };
}

if (!customElements.get('moats-featured-card')) customElements.define('moats-featured-card', MoatsFeaturedCard);
