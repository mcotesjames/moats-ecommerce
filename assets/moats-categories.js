/** Shared collection-image preview; links remain normal links on all devices. */
class MoatsCategories extends HTMLElement {
  #controller;
  #links;
  #images;
  #revision = 0;

  connectedCallback() {
    this.#controller = new AbortController();
    const { signal } = this.#controller;
    this.#links = [...this.querySelectorAll('[data-category-link]')];
    this.#images = [...this.querySelectorAll('[data-category-image]')];
    this.addEventListener('pointerover', this.#onHover, { signal });
    this.addEventListener('focusin', this.#onFocus, { signal });
    this.addEventListener('shopify:block:select', this.#onEditorSelect, { signal });
    this.setAttribute('data-ready', '');
  }

  disconnectedCallback() { this.#controller?.abort(); }

  #activate(id) {
    if (!this.#links.some(link => link.dataset.categoryLink === id)) return;
    for (const link of this.#links) link.classList.toggle('is-active', link.dataset.categoryLink === id);
    const revision = ++this.#revision;
    const image = this.#images.find(item => item.dataset.categoryImage === id)?.querySelector('img');
    const show = () => {
      if (revision !== this.#revision || !this.isConnected) return;
      for (const panel of this.#images) panel.hidden = panel.dataset.categoryImage !== id;
    };
    image?.setAttribute('loading', 'eager');
    // Retain the previous image until the next one is ready, including on rapid hover.
    if (image && !image.complete) image.decode().then(show, show);
    else show();
  }

  #onHover = (event) => {
    if (event.pointerType === 'touch' || !(event.target instanceof Element)) return;
    const link = event.target.closest('[data-category-link]');
    if (link && this.contains(link)) this.#activate(link.dataset.categoryLink);
  };

  #onFocus = (event) => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest('[data-category-link]');
    if (link && this.contains(link)) this.#activate(link.dataset.categoryLink);
  };

  #onEditorSelect = (event) => {
    if (!(event.target instanceof Element)) return;
    const block = event.target.closest?.('[data-category-block]');
    if (block) this.#activate(block.dataset.categoryBlock);
  };
}
if (!customElements.get('moats-categories')) customElements.define('moats-categories', MoatsCategories);
