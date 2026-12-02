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
    for (const text of this.querySelectorAll('.moats-card__details h3, .moats-card__subtitle')) this.#observer?.observe(text);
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
      const heights = [...this.querySelectorAll('.moats-card__details')].map(el => el.getBoundingClientRect().height);
      this.style.setProperty('--moats-featured-details-height', `${Math.max(0, ...heights)}px`);
    });
  };
}
if (!customElements.get('moats-featured-products')) customElements.define('moats-featured-products', MoatsFeaturedProducts);
