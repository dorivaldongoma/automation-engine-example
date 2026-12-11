import { expect, type Locator, type Page } from '@playwright/test';

export type Buyer = { firstName: string; lastName: string; postalCode: string };

/** Carrinho e os três passos do checkout: dados do comprador, resumo e confirmação. */
export class CheckoutPage {
  private readonly cartItems: Locator;
  private readonly checkout: Locator;
  private readonly firstName: Locator;
  private readonly lastName: Locator;
  private readonly postalCode: Locator;
  private readonly continueButton: Locator;
  private readonly finish: Locator;
  private readonly confirmation: Locator;

  constructor(param: { page: Page }) {
    this.cartItems = param.page.locator('[data-test="inventory-item-name"]');
    this.checkout = param.page.getByRole('button', { name: 'Checkout' });
    this.firstName = param.page.getByPlaceholder('First Name');
    this.lastName = param.page.getByPlaceholder('Last Name');
    this.postalCode = param.page.getByPlaceholder('Zip/Postal Code');
    this.continueButton = param.page.getByRole('button', { name: 'Continue' });
    this.finish = param.page.getByRole('button', { name: 'Finish' });
    this.confirmation = param.page.getByRole('heading', { name: 'Thank you for your order!' });
  }

  async expectCartItems(param: { products: string[] }) {
    await expect(this.cartItems).toHaveText(param.products);
  }

  async fillBuyer(param: Buyer) {
    await this.checkout.click();
    await this.firstName.fill(param.firstName);
    await this.lastName.fill(param.lastName);
    await this.postalCode.fill(param.postalCode);
    await this.continueButton.click();
  }

  async finishOrder() {
    await this.finish.click();
  }

  async expectOrderConfirmed() {
    await expect(this.confirmation).toBeVisible();
  }
}
