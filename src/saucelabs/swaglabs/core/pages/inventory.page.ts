import { expect, type Locator, type Page } from '@playwright/test';

export type SortOption = 'az' | 'za' | 'lohi' | 'hilo';

export class InventoryPage {
  private readonly title: Locator;
  private readonly items: Locator;
  private readonly prices: Locator;
  private readonly sort: Locator;
  private readonly cartBadge: Locator;
  private readonly cartLink: Locator;

  constructor(param: { page: Page }) {
    this.title = param.page.locator('[data-test="title"]');
    this.items = param.page.locator('[data-test="inventory-item"]');
    this.prices = param.page.locator('[data-test="inventory-item-price"]');
    this.sort = param.page.locator('[data-test="product-sort-container"]');
    this.cartBadge = param.page.locator('[data-test="shopping-cart-badge"]');
    this.cartLink = param.page.locator('[data-test="shopping-cart-link"]');
  }

  async expectCatalogue(param: { products: number }) {
    await expect(this.title).toHaveText('Products');
    await expect(this.items).toHaveCount(param.products);
  }

  async addToCart(param: { product: string }) {
    await this.items
      .filter({ hasText: param.product })
      .getByRole('button', { name: 'Add to cart' })
      .click();
  }

  async expectCartCount(param: { count: number }) {
    await expect(this.cartBadge).toHaveText(String(param.count));
  }

  async openCart() {
    await this.cartLink.click();
  }

  async sortBy(param: { option: SortOption }) {
    await this.sort.selectOption(param.option);
  }

  /** Os preços do catálogo, pela ordem em que aparecem, estão do mais barato ao mais caro. */
  async expectPricesAscending() {
    await expect(this.prices.first()).toBeVisible();
    const prices = (await this.prices.allTextContents()).map((text) =>
      Number(text.replace('$', '')),
    );
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  }
}
