import { lockScroll, unlockScroll } from '@theme/utilities';

/** Paper navigation with native dialog focus trapping and Horizon scroll locking. */
class MoatsNavigation extends HTMLElement {
  #controller;
  #resizeObserver;
  #dialog;
  #opener;
  #submenuTrigger;
  #desktop = window.matchMedia('(min-width: 750px)');

  connectedCallback() {
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    this.#dialog = this.querySelector('dialog');
    this.#opener = this.querySelector('[data-menu-open]');
    this.#opener.hidden = false;
    this.setAttribute('data-ready', '');
    // Close the menu before Horizon opens a cart dialog from inside it.
    this.addEventListener('click', this.#onClick, { signal, capture: true });
    this.#dialog.addEventListener('close', this.#onClose, { signal });
    this.#dialog.addEventListener('cancel', this.#onCancel, { signal });
    this.#desktop.addEventListener('change', this.#onBreakpointChange, { signal });
    this.#resizeObserver = new ResizeObserver(this.#measure);
    this.#resizeObserver.observe(this);
  }

  disconnectedCallback() {
    this.#dialog?.close();
    unlockScroll(this.#dialog);
    this.#controller?.abort();
    this.#resizeObserver?.disconnect();
  }

  #measure = () => {
    document.body.style.setProperty('--header-height', `${this.offsetHeight}px`);
    document.body.style.setProperty('--header-group-height', `${this.closest('#header-group')?.offsetHeight ?? this.offsetHeight}px`);
  };

  #onBreakpointChange = () => {
    if (this.#desktop.matches) this.#dialog.close();
  };

  #onClick = (event) => {
    const target = event.target instanceof Element ? event.target.closest('button, a') : null;
    if (!target) return;
    if (target.hasAttribute('data-menu-open')) {
      this.#reset();
      this.#dialog.showModal();
      lockScroll(this.#dialog);
      this.#opener.setAttribute('aria-expanded', 'true');
    } else if (target.hasAttribute('data-menu-close')) {
      this.#dialog.close();
    } else if (target.hasAttribute('data-submenu-open')) {
      const panel = this.querySelector(`#${CSS.escape(target.dataset.submenuOpen)}`);
      if (!panel) return;
      this.querySelector('[data-main-panel]').hidden = true;
      panel.hidden = false;
      target.setAttribute('aria-expanded', 'true');
      this.#submenuTrigger = target;
      panel.querySelector('[data-submenu-back]').focus();
      this.#dialog.scrollTop = 0;
    } else if (target.hasAttribute('data-submenu-back')) {
      this.#back();
    } else if (this.#dialog.contains(target) && (target.matches('a') || target.getAttribute('aria-controls') === 'cart-drawer')) {
      this.#dialog.close();
    }
  };

  #back() {
    const trigger = this.#submenuTrigger;
    this.#reset();
    trigger?.focus();
  }

  #reset() {
    this.querySelector('[data-main-panel]').hidden = false;
    for (const panel of this.querySelectorAll('[data-submenu]')) panel.hidden = true;
    for (const trigger of this.querySelectorAll('[data-submenu-open]')) trigger.setAttribute('aria-expanded', 'false');
    this.#submenuTrigger = undefined;
  }

  #onCancel = (event) => {
    if (!this.#submenuTrigger) return;
    event.preventDefault();
    this.#back();
  };

  #onClose = () => {
    unlockScroll(this.#dialog);
    this.#opener.setAttribute('aria-expanded', 'false');
    this.#reset();
  };
}

if (!customElements.get('moats-navigation')) customElements.define('moats-navigation', MoatsNavigation);
